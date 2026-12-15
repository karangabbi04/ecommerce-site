import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { prisma } from "../lib/prisma.js";
import { uploadToCloudinary } from "../utils/CloudinaryUpload.js";
import { getCache, setCache } from "../services/cache.service.js";

import { adminProductQuerySchema, productQuerySchema,productIdParamsSchema,createProductSchema, productStatusUpdateSchema } from "../validations/product-validation.js";

import { productService } from "../services/product.service.js";
import { acquireLock, releaseLock, waitForCache } from "../lib/distributedLock.js";

// Create a new product
const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const result = createProductSchema.safeParse(req.body);

  if (!result.success) {
    // throw an error instead of returning a response to satisfy asyncHandler typing
    throw new ApiError(400, JSON.stringify(result.error.flatten()));
  }

  const productData = result.data;
  const { name, description, tag, price, stock, status, category } = productData;

  const files = req.files as Express.Multer.File[];

  if (!files || files.length === 0) {
    throw new ApiError(400, "At least one product image is required");
  }

  // const uploadedImages = await Promise.all(
  //   files.map((file) => uploadToCloudinary(file.path, "ecocraft/products"))
  // );


  const product = await productService.createProducts({
    productData,
    files,

  });



  console.log("product created successfully:", product);

  res
    .status(201)
    .json(new ApiResponse(201, product, "Product created successfully"));
  
});

// delete a product by ID
const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  if (!id || Array.isArray(id)) {
    throw new ApiError(400, "Product id is required");
  }

  // 2. Check product exist karta hai ya nahi
  const product = await prisma.product.findUnique({
    where: { id },
  });

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  // 3. Delete product
  await prisma.product.delete({
    where: { id },
  });

  res.status(200).json(new ApiResponse(200, null, "Product deleted successfully"));
});





// get single product by ID
const getProductById = asyncHandler(async (req: Request, res: Response) => {
  console.log(req.body);
  console.log(req.params);

  const { id } = productIdParamsSchema.parse(req.params);

  if (!id) {
    throw new ApiError(400, "Product id is required");
  }

  const product = await productService.getProductById(id);

  res.status(200).json(new ApiResponse(200, product, "Product fetched successfully"));
});






//get products by slug
const getProductBySlug = asyncHandler<{ slug: string }>(async (req, res) => {
  const { slug } = req.params;

  if (!slug) {
    throw new ApiError(400, "Product slug is required");
  }

  const product = await prisma.product.findFirst({
    where: { slug, status: "ACTIVE" },
    include: { images: true },
  });

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  res.status(200).json(new ApiResponse(200, product, "Product fetched successfully"));
});

//get all products with pagination, filtering, sorting
export const getAllProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = productQuerySchema.parse(req.query);
  const categoryKey = query.category
    ? encodeURIComponent(query.category.trim().toLowerCase())
    : "all";
  const searchKey = query.search
    ? encodeURIComponent(query.search.trim().toLowerCase())
    : "all";
  const sortKey = query.sort ?? "newest";
  const cacheKey =
    `products:response:v1:category:${categoryKey}:search:${searchKey}` +
    `:page:${query.page}:limit:${query.limit}:sort:${sortKey}`;
  const lockKey = `products:lock:${cacheKey}`;

  const cachedResponse = await getCache(cacheKey);
  if (cachedResponse) {
    res.status(cachedResponse.statusCode ?? 200).json(cachedResponse);
    return;
  }

  const lockAcquired = await acquireLock(lockKey, 10); // 10 seconds TTL for the lock

  if (!lockAcquired) {
    const cachedAfterWait = await waitForCache(cacheKey);
    if (cachedAfterWait) {
      res.status(cachedAfterWait.statusCode ?? 200).json(cachedAfterWait);
      return;
    }
  }

  try {
    if (lockAcquired) {
      const cachedAgain = await getCache(cacheKey);
      if (cachedAgain) {
        res.status(cachedAgain.statusCode ?? 200).json(cachedAgain);
        return;
      }
    }

    const result = await productService.getAllProducts(query);
    const response = new ApiResponse(200, result, "Products fetched successfully");
    await setCache(cacheKey, response, 1800);
    res.status(200).json(response);
  } finally {
    if (lockAcquired) {
      await releaseLock(lockKey);
    }
  }

});


const getallproductsforadmin = asyncHandler(async (req: Request, res: Response) => {
  const parsedQuery = adminProductQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    throw new ApiError(400, JSON.stringify(parsedQuery.error.flatten()));
  }

  const products = await productService.getallproductsforadmin(parsedQuery.data);

  res.status(200).json(new ApiResponse(200, products, "Products fetched successfully"));

});

const updateProductStatus = asyncHandler(async (req: Request, res: Response) => {
  const params = productIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new ApiError(400, JSON.stringify(params.error.flatten()));
  }

  const body = productStatusUpdateSchema.safeParse(req.body);
  if (!body.success) {
    throw new ApiError(400, JSON.stringify(body.error.flatten()));
  }

  const product = await productService.updateProductStatus(
    params.data.id,
    body.data.status
  );

  res.status(200).json(
    new ApiResponse(200, product, "Product status updated successfully")
  );
});

const updateProductPrice = asyncHandler(async (req: Request, res: Response) => {
  const params = productIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new ApiError(400, JSON.stringify(params.error.flatten()));
  }

  const { price } = req.body;
  if (typeof price !== "number" || price < 0) {
    throw new ApiError(400, "Invalid price value");
  }

  const reason = req.body.reason ;
  console.log("Reason for price change:", reason);

  if (!reason || typeof reason !== "string" || reason.trim() === "") {
    throw new ApiError(400, "Reason for price change is required and must be a non-empty string");
  }

  const product = await productService.updateProductPrice(params.data.id, price,reason);

  res.status(200).json(
    new ApiResponse(200, product, "Product price updated successfully")
  );
});

const getProductPriceHistory = asyncHandler(async (req: Request, res: Response) => {
  const params = productIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new ApiError(400, JSON.stringify(params.error.flatten()));
  }

  const history = await productService.priceHistory(params.data.id);

  res.status(200).json(
    new ApiResponse(200, history, "Product price history fetched successfully")
  );
});

export { 
    createProduct,
    updateProductPrice,
     deleteProduct,
     getProductById,
     getProductBySlug,
     getallproductsforadmin,
      updateProductStatus,
      getProductPriceHistory 
  };


