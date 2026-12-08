import { ProductQueryDto } from "../DTO/product-query-dto.js";
import { ApiError } from "../utils/apiError.js";
import {prisma} from "../lib/prisma.js";
import { getPagination, createPagination } from "../utils/pagination.js";
import slugify from "slugify";
import { uploadToCloudinary } from "../utils/CloudinaryUpload.js";
import {buildProductInclude,buildProductOrderBy,buildProductWhere,} from "../helper/product-query.helper.js";

import { transformProduct, transformProducts,} from "../helper/product-transform.helper.js";

import { productRepository } from "../repositories/product.repository.js";
import {
  CreateProductInput,
  CreateProductFromAIToolInput,
} from "../validations/product-validation.js"
import { analyticsRepository } from "../repositories/Analytics.repository.js";
import type { AdminProductQueryDto } from "../validations/product-validation.js";
import { Prisma } from "@prisma/client";

interface CreateProductParams {
  productData: CreateProductInput;
  files: Express.Multer.File[];
}

const include = buildProductInclude();


const createProducts = async ({productData,
  files,
}: CreateProductParams) => {

const baseSlug = slugify(productData.name, {
    lower: true,
    strict: true,
    trim: true,
  });

  const existingProduct = await productRepository.findbyslug(baseSlug);
  

  const slug = existingProduct ? `${baseSlug}-${Date.now()}` : baseSlug;

  const uploadedImages = await Promise.all(
    files.map((file) => uploadToCloudinary(file.path, "ecocraft/products"))
  );

  if (uploadedImages.length === 0) {
    throw new ApiError(400, "At least one product image is required");
  }
   if(!uploadedImages){
        throw new ApiError(500, "some error occured while uploading images");
   }

  const product = await productRepository.create(
  prisma,
  {
    name: productData.name,
    slug,
    description: productData.description,
    tag: productData.tag ?? "",
    price: Number(productData.price),
    stock: Number(productData.stock),
    status: productData.status,
    categoryId: {
      connect: {
        id: productData.category,
      },
    },
    images: uploadedImages.map((image) => ({
      url: image.url,
      publicId: image.publicId,
    })),
  }
);

if (!product) {
    throw new ApiError(500, "Failed to create product");
  }

  return product;


};

const createProductFromAITool = async (productData: CreateProductFromAIToolInput) => {
  const categorySlug = slugify(productData.category, { lower: true, strict: true, trim: true });
  const category = await prisma.category.findFirst({
    where: {
      OR: [
        { slug: categorySlug },
        { name: { equals: productData.category, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (!category) {
    throw new ApiError(400, `Category '${productData.category}' was not found`);
  }

  const baseSlug = slugify(productData.name, { lower: true, strict: true, trim: true });
  const existingProduct = await productRepository.findbyslug(baseSlug);
  const slug = existingProduct ? `${baseSlug}-${Date.now()}` : baseSlug;

  const product = await productRepository.create(prisma, {
    name: productData.name,
    slug,
    description: productData.description,
    tag: productData.tag ?? "",
    price: productData.price,
    stock: productData.stock,
    status: productData.status,
    categoryId: { connect: { id: category.id } },
    images: productData.imageUrls.map((url) => ({
      url,
      publicId: `external:${new URL(url).hostname}`,
    })),
  });

  return product;
};







const getAllProducts = async (
  query: ProductQueryDto
) => {

  const { skip, take } = getPagination(query);

  const where = buildProductWhere(query);

  const orderBy = buildProductOrderBy(query.sort);


  const [products, totalProducts] = await Promise.all([
    productRepository.findMany({
      where,
      orderBy,
      include,
      skip,
      take,
    }),
    productRepository.count(where),
  ]);

  return {
    products: transformProducts(products as any),
    pagination: createPagination({
      page: query.page,
      limit: query.limit,
      total: totalProducts,
    }),
  };

};

const getProductById = async (id: string) => {
  const product = await productRepository.findById(id);

  if (!product || product.status !== "ACTIVE") {
    throw new ApiError(404, "Product not found");
  }

  return product;
};

const updateProductStatus = async (
  id: string,
  status: Prisma.ProductUpdateInput["status"]
) => {
  const product = await productRepository.findById(id);
  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const updatedProduct = await productRepository.updateStatus(id, status);
  return updatedProduct;
};

const getallproductsforadmin = async (query: AdminProductQueryDto) => {
  const where: Prisma.ProductWhereInput = {};
  const { skip, take } = getPagination(query);
  const orderBy = buildProductOrderBy(query.sort);

  if (query.status && query.status !== "ALL") {
    where.status = query.status;
  }

  if (query.categoryId) {
    where.categoryId = query.categoryId;
  }

  if (query.search) {
    where.name = { contains: query.search, mode: "insensitive" };
  }

  if (query.stockStatus === "LOW_STOCK") {
    where.stock = { gt: 0, lt: query.lowStockThreshold };
  } else if (query.stockStatus === "OUT_OF_STOCK") {
    where.stock = 0;
  } else if (query.stockStatus === "IN_STOCK") {
    where.stock = { gte: query.lowStockThreshold };
  }

  const [products, totalProducts, orderItemsCount] = await Promise.all([
    productRepository.findall(where, skip, take, orderBy),
    productRepository.countAll(where),
    analyticsRepository.orderStats(),
  ]);

  return {
    products: products.map((product) => {
    const orderItem = orderItemsCount.find(
      (item) => item.productId === product.id
    );
    const stockStatus = product.stock === 0
      ? "OUT_OF_STOCK"
      : product.stock < query.lowStockThreshold
        ? "LOW_STOCK"
        : "IN_STOCK";

    return {
      ...product,
      orderCount: orderItem?._count.productId ?? 0,
      stockStatus,
    };
    }),
    pagination: createPagination({
      page: query.page,
      limit: query.limit,
      total: totalProducts,
    }),
  };
};

const updateProductPrice = async (id: string, price: number, reason:string) => {
  const product = await productRepository.findById(id);
  if (!product) {
    throw new ApiError(404, "Product not found");
  }


  const oldPrice = Number(product.price);

  if (!Number.isFinite(price) || price <= 0) {
    throw new ApiError(400, "Price must be a positive number");
  }

  const updatedProduct = await prisma.$transaction(async (tx) => {

    const updatedProduct = await productRepository.updatePrice(tx, id, price, oldPrice);

    if (oldPrice !== price) {
      await tx.priceHistory.create({
        data: {
          productId: id,
          oldPrice,
          newPrice: price,
          reason: reason ,
          changedBy: "SYSTEM",
        },
      });
    }

    return updatedProduct;
  });

  return updatedProduct;
};

const bulkUpdateProductPrices = async (input: {
  priceBelow: number;
  newPrice: number;
  reason: string;
  categoryId?: string;
  status?: Prisma.ProductWhereInput["status"];
  changedBy?: string;
}) => {
  const { priceBelow, newPrice, reason, categoryId, status, changedBy = "SYSTEM" } = input;

  if (!Number.isFinite(priceBelow) || priceBelow <= 0) {
    throw new ApiError(400, "priceBelow must be a positive number");
  }
  if (!Number.isFinite(newPrice) || newPrice <= 0) {
    throw new ApiError(400, "newPrice must be a positive number");
  }
  if (!reason.trim()) {
    throw new ApiError(400, "A reason is required for a bulk price update");
  }

  const where: Prisma.ProductWhereInput = {
    price: { lt: priceBelow },
    ...(categoryId ? { categoryId } : {}),
    ...(status ? { status } : {}),
  };

  const result = await prisma.$transaction(async (tx) => {
    const products = await tx.product.findMany({
      where,
      select: { id: true, name: true, price: true },
      take: 1001,
    });

    if (products.length > 1000) {
      throw new ApiError(400, "More than 1000 products match; narrow the filters and retry");
    }

    await Promise.all(products.map(async (product) => {
      const oldPrice = Number(product.price);
      await productRepository.updatePrice(tx, product.id, newPrice, oldPrice);

      if (oldPrice !== newPrice) {
        await tx.priceHistory.create({
          data: {
            productId: product.id,
            oldPrice,
            newPrice,
            reason: reason.trim(),
            changedBy,
          },
        });
      }
    }));

    return {
      updatedCount: products.length,
      products: products.map((product) => ({
        id: product.id,
        name: product.name,
        oldPrice: Number(product.price),
        newPrice,
      })),
    };
  });

  return result;
};


const priceHistory = async (id: string) => {
  const product = await productRepository.findById(id);
  if (!product) {
    throw new ApiError(404, "Product not found");
  }
    const history = await productRepository.pricehistory(prisma, id);
    return history;
  };

export const productService = {

  getAllProducts,
  getProductById,
  updateProductStatus,
  createProducts,
  createProductFromAITool,
  getallproductsforadmin,
  updateProductPrice,
  bulkUpdateProductPrices,
  priceHistory,

};