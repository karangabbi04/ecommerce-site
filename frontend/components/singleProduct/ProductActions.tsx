"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Loader2, ShoppingCart, CreditCard } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useAddToCart } from "@/hooks/mutations/usecart";
import { cartService } from "@/services/cart.service";
import { useStore } from "@/store/useStore";
import type { CartResponse } from "@/types/cart";

type ProductActionsProps = {
  productId: string;
  quantity: number;
  disabled?: boolean;
  className?: string;
};

export default function ProductActions({
  productId,
  quantity,
  disabled = false,
  className,
}: ProductActionsProps) {
  const router = useRouter();

  const { mutate: addToCart, isPending } = useAddToCart();
  const { data: cartData } = useQuery<CartResponse>({
    queryKey: ["cart"],
    queryFn: cartService.getCart,
    enabled: false,
  });
  const setCartOpen = useStore((s: any) => s.setCartOpen);

  // Check karo ki product pehle se cart mein hai ya nahi
  const isInCart =
    cartData?.items?.some((item: any) => item.product?.id === productId) ?? false;

  const handleAddToCart = () => {
    if (disabled || isPending) return;

    addToCart({
      productId,
      quantity,
    });
  };

  const handleBuyNow = () => {
    if (disabled || isPending) return;

    // Agar product already cart mein hai to seedha cart open karo
    if (isInCart) {
      setCartOpen(true);
      return;
    }

    // Warna pehle cart mein add karo, phir cart open karo
    addToCart(
      { productId, quantity },
      {
        onSuccess: () => {
          setCartOpen(true);
        },
      }
    );
  };

  return (
    <div
      className={cn(
        "flex flex-row gap-2 sm:gap-3",
        className
      )}
    >
      {/* Add To Cart */}
      <Button
        type="button"
        size="lg"
        variant="default"
        disabled={disabled || isPending}
        onClick={handleAddToCart}
        className="h-12 min-w-0 flex-1 px-2 text-xs sm:h-14 sm:px-4 sm:text-sm"
      >
        {isPending && !isInCart ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Adding...
          </>
        ) : (
          <>
            <ShoppingCart className="mr-2 h-4 w-4" />
            Add to Cart
          </>
        )}
      </Button>

      {/* Buy Now */}
      <Button
        type="button"
        size="lg"
        variant="secondary"
        disabled={disabled || isPending}
        onClick={handleBuyNow}
        className="h-12 min-w-0 flex-1 px-2 text-xs sm:h-14 sm:px-4 sm:text-sm"
      >
        <CreditCard className="mr-2 h-4 w-4" />
        {isInCart ? "View Cart" : "Buy Now"}
      </Button>
    </div>
  );
}