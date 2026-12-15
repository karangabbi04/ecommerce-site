import { api } from "@/lib/api";
import { off } from "process";
import type { CartItem, CartResponse } from "@/types/cart";

const asObject = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null;

export const normalizeCartResponse = (value: unknown): CartResponse => {
    const response = asObject(value);
    if (!response || !Array.isArray(response.items)) {
        throw new Error("Invalid cart response received from server.");
    }

    const cart = asObject(response.cart) ?? response;
    const cartId = cart.id;
    if (typeof cartId !== "string") {
        throw new Error("Cart response is missing its cart ID.");
    }

    const items = response.items.flatMap((value): CartItem[] => {
        const item = asObject(value);
        if (!item) return [];

        const product = asObject(item.product) ?? {};
        const id = item.id;
        const productId = product.id ?? item.productId;
        const name = product.name ?? item.name;
        const price = Number(product.price ?? item.price);
        const stock = Number(product.stock ?? item.stock);
        const quantity = Number(item.quantity);

        if (
            typeof id !== "string" ||
            typeof productId !== "string" ||
            typeof name !== "string" ||
            !Number.isFinite(price) ||
            !Number.isFinite(stock) ||
            !Number.isFinite(quantity)
        ) {
            return [];
        }

        const rawImages = Array.isArray(product.images)
            ? product.images
            : typeof item.image === "string"
                ? [{ url: item.image }]
                : [];
        const images = rawImages.flatMap((rawImage) => {
            const image = asObject(rawImage);
            return typeof image?.url === "string"
                ? [{ id: typeof image.id === "string" ? image.id : productId, url: image.url }]
                : [];
        });

        return [{
            id,
            quantity,
            product: {
                id: productId,
                name,
                slug: typeof product.slug === "string"
                    ? product.slug
                    : typeof item.slug === "string"
                        ? item.slug
                        : "",
                price,
                stock,
                images,
            },
        }];
    });

    const subtotal = Number(response.subtotal);
    const totalItems = Number(response.totalItems);
    if (!Number.isFinite(subtotal) || !Number.isFinite(totalItems)) {
        throw new Error("Cart response is missing valid totals.");
    }

    return {
        cart: {
            id: cartId,
            userId: typeof cart.userId === "string" ? cart.userId : null,
            guestId: typeof cart.guestId === "string" ? cart.guestId : null,
        },
        items,
        subtotal,
        totalItems,
    };
};


export type addToCartPayload = {

    productId : string,
    quantity : number

};

export type checkoutpayload = {
    userId? : string,
    guestId? : string
};


export const cartService ={

    async addToCart(paylaod : addToCartPayload){
        console.log("jit api")

        const response = await api.post(`/cart/items`,paylaod);

        if(!response){

            console.log ("add to cart api not working ");
        }
        console.log("ad to cart respoc",response)

        return response.data ;

    },

    async getCart(){
        console.log("cart get api is called")
        const response = await api.get(`/cart/get-cart`)
    
        if(!response){

            console.log ("add to cart api not working ");
        }
        console.log("ad to cart respoc",response)

        return normalizeCartResponse(response.data.data);
    },

    async updateCartItemQuantity(productId : string,quantity : number){
        console.log("update cart item quantity api is called")
        const response = await api.patch(`/cart/items/${productId}`,{quantity})
    
        if(!response){

            console.log ("update cart item quantity api not working ");
        }
        console.log("update cart item quantity respoc",response)

        return normalizeCartResponse(response.data.data);

    },
    async removeCartItem(itemId : string){
        console.log("remove cart item api is called")
        const response = await api.delete(`/cart/items/${itemId}`)
    
        if(!response){

            console.log ("remove cart item api not working ");
        }
        console.log("remove cart item respoc",response)

        return response.data.data ;
    },



    


};