import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const VERSION_UID = 'plugin::rewind.version';
const BATCH_SIZE = 100;

async function recordBaseline(strapi, uid, entry, apply) {
  const locale = entry.locale ?? null;
  const history = strapi.db.query(VERSION_UID);
  const where = { contentType: uid, relatedDocumentId: entry.documentId, locale };

  if (!apply) return !(await history.findOne({ where, select: ['id'] }));

  return strapi.db.transaction(async ({ trx }) => {
    // Check for history after locking the entry so concurrent runs cannot both seed it.
    const locked = await strapi.db.queryBuilder(uid)
      .select('id').where({ id: entry.id }).first().forUpdate().transacting(trx).execute();
    if (!locked) throw new Error(`An entry in ${uid} disappeared during the backfill`);
    if (await history.findOne({ where, select: ['id'] })) return false;

    const snapshots = strapi.plugin('rewind').service('snapshot');
    const rows = await snapshots.readRows(uid, entry.documentId, [locale]);
    const row = rows.find(({ id }) => id === entry.id);
    if (!row) throw new Error(`Rewind could not read an entry in ${uid}`);

    // Rewind 0.4.4 has no baseline origin. Record it as an unattributed update.
    await snapshots.capture({
      uid, relatedDocumentId: entry.documentId, locale, origin: 'update', before: [row],
    }, null);
    return true;
  });
}

async function backfillType(strapi, uid, apply) {
  const entries = strapi.db.query(uid);
  const draftOnly = strapi.contentTypes[uid].options?.draftAndPublish ? { publishedAt: null } : {};
  const counts = { baselines: 0, existing: 0 };

  let afterId = 0;
  while (true) {
    const batch = await entries.findMany({
      select: ['id', 'documentId', 'locale'],
      where: { ...draftOnly, id: { $gt: afterId } },
      orderBy: { id: 'asc' },
      limit: BATCH_SIZE,
    });
    if (batch.length === 0) return counts;

    for (const entry of batch) {
      const baseline = await recordBaseline(strapi, uid, entry, apply);
      counts[baseline ? 'baselines' : 'existing']++;
    }
    if (batch.length < BATCH_SIZE) return counts;
    afterId = batch.at(-1).id;
  }
}

async function main() {
  const { values } = parseArgs({ options: { apply: { type: 'boolean' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Usage: yarn rewind:baseline [--apply]\nDry run by default. Pass --apply to create missing Rewind snapshots.');
    return;
  }

  const appDir = process.cwd();
  const distDir = resolve(appDir, 'dist');
  if (!existsSync(join(distDir, 'config', 'plugins.js'))) {
    throw new Error('Run yarn build in the Strapi checkout before seeding Rewind history');
  }

  process.env.NODE_ENV ??= 'production';
  const require = createRequire(import.meta.url);
  const { createStrapi } = require('@strapi/strapi');
  const strapi = createStrapi({ appDir, distDir });

  try {
    await strapi.register();
    if (!strapi.plugins.rewind) throw new Error('Rewind must be enabled before seeding history');
    // The CMS owns scheduled pruning. This short-lived process only seeds history.
    strapi.config.set('plugin::rewind.retention.enabled', false);
    await strapi.bootstrap();

    const apply = values.apply ?? false;
    const label = apply ? 'seeded' : 'to seed';
    const totals = { baselines: 0, existing: 0 };

    for (const uid of strapi.config.get('plugin::rewind.contentTypes')) {
      const { baselines, existing } = await backfillType(strapi, uid, apply);
      console.log(`${uid}: ${baselines} ${label}, ${existing} with history`);
      totals.baselines += baselines;
      totals.existing += existing;
    }
    console.log(`${apply ? 'Backfill' : 'Dry run'}: ${totals.baselines} ${label}, ${totals.existing} with history`);
  } finally {
    await strapi.destroy();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
