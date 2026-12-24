FROM node:22-alpine
RUN apk add --no-cache python3 py3-pip git bash curl ca-certificates
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
ENV DATA_DIR=/data PORT=10000 NODE_ENV=production
EXPOSE 10000
CMD ["node", "server.js"]
