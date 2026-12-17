import Image from "next/image";

interface ProductCardProps {
  item: {
    id: string;
    image?: string | null;
    productName: string;
    quantity: number;
    unitPrice: number;
    product?: {
      imageUrl?: string | null;
      images?: { url: string }[] | null;
    } | null;
  };
}

export default function ProductCard({
  item,
}: ProductCardProps) {
  const imageUrl =
    item.image ||
    item.product?.images?.[0]?.url ||
    item.product?.imageUrl ||
    "/image.png";

  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="flex gap-4">
        <div className="relative h-20 w-20 shrink-0">
          <div className="h-full w-full overflow-hidden rounded-lg bg-zinc-100">
            <Image
              src={imageUrl}
              alt={item.productName}
              width={80}
              height={80}
              className="h-full w-full object-cover"
              unoptimized
            />
          </div>
          <span className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full  bg-black text-[13px] text-white font-semibold shadow-sm">
            {item.quantity}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
              {item.productName}
            </h3>

            <p className="text-sm text-green-600">
              In Stock
            </p>
          </div>

          <p className="shrink-0 font-bold">
            ₹
            {(
              item.unitPrice * item.quantity
            ).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
}