FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY engine ./engine
COPY server.js guard.js ./
ENV NODE_ENV=production PORT=8790
USER pwuser
EXPOSE 8790
CMD ["node", "server.js"]
