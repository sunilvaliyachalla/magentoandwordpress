# PHP-FPM image with every extension Magento 2.4.x needs.
ARG PHP_VERSION=8.3
FROM php:${PHP_VERSION}-fpm-bookworm

ARG HOST_UID=1000
ARG HOST_GID=1000

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      git unzip curl default-mysql-client \
      libfreetype6-dev libjpeg62-turbo-dev libpng-dev libwebp-dev \
      libicu-dev libxslt1-dev libzip-dev \
 && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
 && docker-php-ext-install -j"$(nproc)" \
      bcmath ftp gd intl opcache pdo_mysql soap sockets xsl zip \
 && pecl install redis \
 && docker-php-ext-enable redis \
 && rm -rf /var/lib/apt/lists/* /tmp/pear

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY php.ini /usr/local/etc/php/conf.d/zz-magento.ini

# Run PHP as your host user so ./src stays editable from the host.
RUN groupmod -o -g "${HOST_GID}" www-data \
 && usermod -o -u "${HOST_UID}" -g www-data www-data \
 && mkdir -p /var/www/html /var/www/.composer \
 && chown -R www-data:www-data /var/www

WORKDIR /var/www/html
