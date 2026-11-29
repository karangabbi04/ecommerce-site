"use client";

import { useEffect } from "react";

import CartButton from "./CartButton";
import MiniCartContent from "./miniCartContent";

import { useCart } from "@/hooks/queries/cart";

import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useStore } from "@/store/useStore";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";

export default function CartDropdown() {
  const cartOpen = useStore((s: any) => s.cartOpen);
  const setCartOpen = useStore((s: any) => s.setCartOpen);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("open-cart-after-checkout-expiry") === "true") {
        sessionStorage.removeItem("open-cart-after-checkout-expiry");
        setCartOpen(true);
      }
    } catch {
      // The cart remains available through its button if storage is unavailable.
    }
  }, []);

  const isDesktop = useMediaQuery("(min-width:768px)");

  const { data: cartData } = useCart();

  const totalItems = cartData?.totalItems ?? 0;

  if (isDesktop) {
    return (
      <Popover open={cartOpen} onOpenChange={setCartOpen}>
        <PopoverTrigger asChild>
          <div>
            <CartButton totalItems={totalItems} />
          </div>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          sideOffset={12}
          className="w-105 overflow-hidden rounded-3xl border bg-background p-0 shadow-2xl"
        >
          <MiniCartContent />
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet open={cartOpen} onOpenChange={setCartOpen}>
      <SheetTrigger asChild>
    
         <div>
            <CartButton totalItems={totalItems} />
          </div>
      
      </SheetTrigger>

      <SheetContent
        side="bottom"
        className="flex h-[90vh] max-h-[90vh] flex-col overflow-hidden rounded-t-3xl p-0"
      >
        <MiniCartContent />
      </SheetContent>
    </Sheet>
  );
}