// Read-only GraphQL documents (sent as GET, cacheable).

export const PRODUCT_CARD_FRAGMENT = /* GraphQL */ `
  fragment ProductCard on ProductInterface {
    uid
    sku
    name
    url_key
    stock_status
    small_image { url label }
    price_range {
      minimum_price {
        final_price { value currency }
        regular_price { value currency }
      }
    }
  }
`;

export const PRODUCTS_QUERY = /* GraphQL */ `
  query Products(
    $search: String
    $filter: ProductAttributeFilterInput
    $pageSize: Int = 12
    $currentPage: Int = 1
  ) {
    products(search: $search, filter: $filter, pageSize: $pageSize, currentPage: $currentPage) {
      total_count
      page_info { current_page total_pages }
      items { ...ProductCard }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
`;

export const PRODUCT_BY_URL_KEY_QUERY = /* GraphQL */ `
  query ProductByUrlKey($urlKey: String!) {
    products(filter: { url_key: { eq: $urlKey } }) {
      items {
        ...ProductCard
        meta_title
        meta_description
        short_description { html }
        description { html }
        media_gallery { url label }
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
`;

/** Top-level categories under the default root category (id 2). */
export const CATEGORIES_QUERY = /* GraphQL */ `
  query Categories {
    categories(filters: { parent_id: { in: ["2"] } }) {
      items { uid name url_key }
    }
  }
`;

export const CATEGORY_QUERY = /* GraphQL */ `
  query Category($uid: String!) {
    categories(filters: { category_uid: { eq: $uid } }) {
      items { uid name url_key }
    }
  }
`;

export const CART_FIELDS_FRAGMENT = /* GraphQL */ `
  fragment CartFields on Cart {
    id
    total_quantity
    items {
      uid
      quantity
      product { sku name }
      prices { row_total { value currency } }
    }
    prices { grand_total { value currency } }
  }
`;

export const CART_QUERY = /* GraphQL */ `
  query Cart($cartId: String!) {
    cart(cart_id: $cartId) { ...CartFields }
  }
  ${CART_FIELDS_FRAGMENT}
`;

export const CUSTOMER_CART_QUERY = /* GraphQL */ `
  query CustomerCart {
    customerCart { id }
  }
`;

export const CUSTOMER_QUERY = /* GraphQL */ `
  query Customer {
    customer {
      firstname
      lastname
      email
      orders(pageSize: 10) {
        items {
          number
          order_date
          status
          total { grand_total { value currency } }
        }
      }
    }
  }
`;
