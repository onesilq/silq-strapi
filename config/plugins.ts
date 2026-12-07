export default ({ env }) => ({
  rewind: {
    enabled: env.bool('CODEX_REWIND_ENABLED', false),
    config: {
      contentTypes: ['api::article.article'],
      trackApiWrites: true,
    },
  },
  upload: {
    config: {
      sizeLimit: 10 * 1024 * 1024, // 10MB in bytes
    },
  },
});
