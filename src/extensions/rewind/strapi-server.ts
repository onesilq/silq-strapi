import type { Core } from '@strapi/strapi';

type RewindPlugin = {
  policies?: Record<string, Core.Policy>;
  routes: { admin: Core.RouterInput };
};

type AdminPolicyContext = Core.PolicyContext & {
  state?: {
    auth?: { strategy?: { name: string } };
    user?: { roles?: { code: string }[] };
  };
};

export default (plugin: RewindPlugin) => {
  // Rewind snapshots contain complete documents, so its routes need a role check.
  plugin.policies = {
    ...plugin.policies,
    'super-admin-session': ({ state }: AdminPolicyContext) =>
      state?.auth?.strategy?.name === 'admin' &&
      state.user?.roles?.some(({ code }) => code === 'strapi-super-admin') === true,
  };

  for (const route of plugin.routes.admin.routes) {
    route.config ??= {};
    route.config.policies = [...(route.config.policies ?? []), 'plugin::rewind.super-admin-session'];
  }

  return plugin;
};
