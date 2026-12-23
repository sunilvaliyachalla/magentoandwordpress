import { CART_FIELDS_FRAGMENT } from './queries';

export const CREATE_EMPTY_CART = /* GraphQL */ `
  mutation CreateEmptyCart {
    createEmptyCart
  }
`;

export const ADD_PRODUCTS_TO_CART = /* GraphQL */ `
  mutation AddProductsToCart($cartId: String!, $items: [CartItemInput!]!) {
    addProductsToCart(cartId: $cartId, cartItems: $items) {
      cart { ...CartFields }
      user_errors { code message }
    }
  }
  ${CART_FIELDS_FRAGMENT}
`;

export const UPDATE_CART_ITEMS = /* GraphQL */ `
  mutation UpdateCartItems($cartId: String!, $uid: ID!, $quantity: Float!) {
    updateCartItems(input: { cart_id: $cartId, cart_items: [{ cart_item_uid: $uid, quantity: $quantity }] }) {
      cart { ...CartFields }
    }
  }
  ${CART_FIELDS_FRAGMENT}
`;

export const REMOVE_ITEM_FROM_CART = /* GraphQL */ `
  mutation RemoveItemFromCart($cartId: String!, $uid: ID!) {
    removeItemFromCart(input: { cart_id: $cartId, cart_item_uid: $uid }) {
      cart { ...CartFields }
    }
  }
  ${CART_FIELDS_FRAGMENT}
`;

export const MERGE_CARTS = /* GraphQL */ `
  mutation MergeCarts($source: String!, $destination: String!) {
    mergeCarts(source_cart_id: $source, destination_cart_id: $destination) { id }
  }
`;

export const GENERATE_CUSTOMER_TOKEN = /* GraphQL */ `
  mutation GenerateCustomerToken($email: String!, $password: String!) {
    generateCustomerToken(email: $email, password: $password) { token }
  }
`;

export const REVOKE_CUSTOMER_TOKEN = /* GraphQL */ `
  mutation RevokeCustomerToken {
    revokeCustomerToken { result }
  }
`;

export const CREATE_CUSTOMER = /* GraphQL */ `
  mutation CreateCustomer($input: CustomerCreateInput!) {
    createCustomerV2(input: $input) { customer { email } }
  }
`;

// Checkout (Phase 3): setShippingAddressesOnCart, setShippingMethodsOnCart,
// setPaymentMethodOnCart, placeOrder.
