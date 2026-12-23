vcl 4.1;

# Starter VCL: passes everything to nginx until Magento is installed.
# bin/setup replaces this file with the VCL that Magento generates
# (bin/magento varnish:vcl:generate), which caches pages and GraphQL GET queries.

backend default {
    .host = "nginx";
    .port = "8080";
    .first_byte_timeout = 600s;
}

sub vcl_recv {
    return (pass);
}
