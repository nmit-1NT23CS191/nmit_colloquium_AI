FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG BACKEND_PUBLIC_URL
RUN npm run build
RUN node -e 'const fs=require("node:fs");const path=require("node:path");const root="dist";const from="http://localhost:8000";const to=process.env.BACKEND_PUBLIC_URL;if(!to||!/^https?:\/\/[^/]+$/.test(to))throw new Error("BACKEND_PUBLIC_URL must be an absolute http(s) origin without a trailing slash");let count=0;const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(/\.(html|js|css|json)$/.test(entry.name)){const text=fs.readFileSync(file,"utf8");const occurrences=text.split(from).length-1;if(occurrences){fs.writeFileSync(file,text.split(from).join(to));count+=occurrences;}}}};walk(root);if(!count)throw new Error("No hardcoded localhost:8000 API URLs were found in the built assets");console.log(`Configured ${count} frontend API URL reference(s).`);'

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
