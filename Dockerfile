FROM node:22-alpine

# Set working directory
WORKDIR /app

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S strapi -u 1001

# Copy package files
COPY package.json yarn.lock ./

# Install build dependencies for the admin bundle and native SQLite driver.
RUN apk add --no-cache --virtual .build-deps python3 make g++ && \
    yarn install --frozen-lockfile && \
    yarn cache clean && \
    apk del .build-deps

# Copy source code
COPY --chown=strapi:nodejs . .

# The admin bundle and server must agree on whether Rewind is enabled.
ARG CODEX_REWIND_ENABLED=false
ENV CODEX_REWIND_ENABLED=$CODEX_REWIND_ENABLED
ENV NODE_ENV=production
RUN yarn build

# Change ownership of the app directory
RUN chown -R strapi:nodejs /app

# Switch to non-root user
USER strapi

# Expose port
EXPOSE 1337

# Set environment variables
ENV HOST=0.0.0.0
ENV PORT=1337

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get({ host: '127.0.0.1', port: process.env.PORT || 1337, path: '/_health' }, (res) => { process.exit(res.statusCode === 204 ? 0 : 1) })"

# Start the application with dumb-init
ENTRYPOINT ["dumb-init", "--"]
CMD ["yarn", "start"]
