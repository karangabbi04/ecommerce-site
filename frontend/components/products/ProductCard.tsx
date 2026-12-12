"use client";

import { memo } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { formatPrice } from "@/lib/format-price";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ProductCardProps {
  compact?: boolean;
  product: {
    id: string | number;
    name: string;
    description: string;
    tag?: string;
    price: number;
    oldPrice?: number;
    images?: { url: string }[];
  };
}

function ProductCard({ product, compact = false }: ProductCardProps) {
  const image = product.images?.[0]?.url ?? "/images/product-placeholder.png";

  return (
    <Card className={`group overflow-hidden border p-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${compact ? "rounded-2xl" : "rounded-3xl"}`}>
      <Link href={`/products/${product.id}`} aria-label={product.name}>
        <div className={`relative w-full overflow-hidden bg-amber-400 ${compact ? "h-36" : "h-33 md:min-h-76"}`}>
          <Image
            src={image}
            alt={product.name}
            fill
            priority={false}
            className="object-cover transition-transform duration-500 group-hover:scale-105 h-36"
            sizes="100%"
          />
        </div>
      </Link>

      <CardContent className={`space-y-1 pb-3 ${compact ? "px-3" : "px-5"}`}>
        {product.tag && (
          <Badge variant="default" className="rounded-full text-[10px] md:text-l bg-green-50 p-2 text-green-100 dark:bg-green-950 dark:text-green-300">
            {product.tag}
          </Badge>
        )}

        <div>
          <Link href={`/products/${product.id}`}>
            <h3 className={`line-clamp-2 font-semibold transition-colors hover:text-primary ${compact ? "text-sm" : "text-s md:text-xl"}`}>
              {product.name}
            </h3>
          </Link>

          <p className={`mt-1 line-clamp-2 text-muted-foreground ${compact ? "text-[10px]" : "text-[10px] md:text-[12px]"}`}>{product.description}</p>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h4 className={`font-bold ${compact ? "text-base" : "text-x md:text-xl"}`}>{formatPrice(product.price)}</h4>

            {product.oldPrice && (
              <p className="text-sm text-muted-foreground line-through">{formatPrice(product.oldPrice)}</p>
            )}
          </div>

          <Button asChild size="icon">
            <Link href={`/products/${product.id}`}>
              <ArrowRight className="h-5 w-5" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default memo(ProductCard);