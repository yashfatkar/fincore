FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --legacy-peer-deps
COPY . .
ARG API_URL
ENV API_URL=$API_URL
RUN npm run build && chown -R node:node .next
USER node
CMD ["npm", "start"]
