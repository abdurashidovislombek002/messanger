FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG PUBLIC_APP_URL=http://localhost:5173
ARG SITE_URL=http://localhost:4321
ENV PUBLIC_APP_URL=$PUBLIC_APP_URL
ENV SITE_URL=$SITE_URL
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
