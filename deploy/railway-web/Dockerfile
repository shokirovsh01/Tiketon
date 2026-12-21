FROM nginx:alpine
ENV PORT=8080
COPY default.conf.template /etc/nginx/templates/default.conf.template
COPY 15-dns.envsh /docker-entrypoint.d/15-dns.envsh
RUN sed -i 's/\r$//' /docker-entrypoint.d/15-dns.envsh && chmod +x /docker-entrypoint.d/15-dns.envsh
