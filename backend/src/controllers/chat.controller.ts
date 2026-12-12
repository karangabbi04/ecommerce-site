import { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { aiService } from "../services/ai.service.js";
import { ZodError } from "zod";
import { deleteFromCloudinary, uploadToCloudinary } from "../utils/CloudinaryUpload.js";

type UploadedImage = Awaited<ReturnType<typeof uploadToCloudinary>>;

interface ChatResponseBody {
  success: boolean;
  data?: {
    reply: string;
    actions: AIServiceResult["actions"];
    requestId: string;
    uploadedImageUrl?: string;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AIServiceResult {
  reply: string;
  actions: Array<{
    function: string;
    args: Record<string, unknown>;
    product?: Record<string, unknown>;
    products?: unknown[];
  }> | null;
}

const AI_TIMEOUT_MS= 45000; // 45 seconds

const MAX_HISTORY_MESSAGES = 10; // Limit the number of messages to send to the AI model

class ChatController {

    chatWithAI = asyncHandler(async (req: Request, res: Response) => {
      const requestId = randomUUID();

        const user =req.user;

        if (!user) {
            throw new ApiError(401, "Unauthorized request");
        }
        
        const { message, conversationHistory } = req.body;

        if (!message || typeof message !== "string") {
            throw new ApiError(400, "Message is required and must be a string");
        }

        let parsedHistory = conversationHistory;
        if (typeof parsedHistory === "string") {
          try {
            parsedHistory = JSON.parse(parsedHistory);
          } catch {
            throw new ApiError(400, "conversationHistory must be valid JSON");
          }
        }

        if (parsedHistory !== undefined && !Array.isArray(parsedHistory)) {
          throw new ApiError(400, "conversationHistory must be an array");
        }

        let timeoutId: NodeJS.Timeout | undefined;
        let uploadedImage: UploadedImage | undefined;
        let productCreatedWithUploadedImage = false;
        let aiProcessing: Promise<AIServiceResult> | undefined;
        let deferImageCleanup = false;
        let imageCleanupAttempted = false;
        let imageCleanupFailed = false;

        const cleanupImageIfUnused = async () => {
          if (!uploadedImage || productCreatedWithUploadedImage || imageCleanupAttempted) {
            return;
          }

          imageCleanupAttempted = true;
          imageCleanupFailed = !(await this.cleanupUploadedImage(uploadedImage, requestId));
        };

        try {
          uploadedImage = req.file
            ? await uploadToCloudinary(req.file.path, "ecocraft/ai-product-images")
            : undefined;

          const timeout = new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error("AI request timed out")),
              AI_TIMEOUT_MS,
            );
          });
          const history = (parsedHistory ?? []).slice(-MAX_HISTORY_MESSAGES);
          aiProcessing = aiService.processMessage(
            message,
            user,
            history,
            uploadedImage?.url,
            (functionName, _args, toolResult) => {
              const productImages = (
                toolResult.data as { images?: unknown[] } | undefined
              )?.images;

              if (
                functionName === "create_product" &&
                toolResult.success &&
                uploadedImage &&
                productImages?.includes(uploadedImage.url)
              ) {
                productCreatedWithUploadedImage = true;
              }
            },
          );
          const result = await Promise.race([
            aiProcessing,
            timeout,
          ]);

          await cleanupImageIfUnused();
          if (imageCleanupFailed) {
            this.sendImageCleanupError(res, requestId);
            return;
          }

          res.status(200).json({
            success: true,
            data: {
              ...result,
              ...(productCreatedWithUploadedImage && uploadedImage
                ? { uploadedImageUrl: uploadedImage.url }
                : {}),
              requestId,
            },
          });
        } catch (error) {
          if (
            uploadedImage &&
            !productCreatedWithUploadedImage &&
            error instanceof Error &&
            error.message.toLowerCase().includes("timed out") &&
            aiProcessing
          ) {
            deferImageCleanup = true;
            void aiProcessing.then(
              cleanupImageIfUnused,
              cleanupImageIfUnused,
            );
          } else {
            await cleanupImageIfUnused();
          }

          if (imageCleanupFailed) {
            console.error(`[${requestId}] AI request failed before product creation:`, error);
            this.sendImageCleanupError(res, requestId);
          } else {
            this.handleError(error, res, requestId);
          }
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
          if (!deferImageCleanup) await cleanupImageIfUnused();
        }
    })

    private async cleanupUploadedImage(image: UploadedImage, requestId: string): Promise<boolean> {
      try {
        await deleteFromCloudinary(image.publicId);
        return true;
      } catch (error) {
        console.error(
          `[${requestId}] Failed to delete unused Cloudinary image ${image.publicId}:`,
          error,
        );
        return false;
      }
    }

    private sendImageCleanupError(res: Response, requestId: string): void {
      this.sendError(
        res,
        502,
        "IMAGE_CLEANUP_FAILED",
        "The product was not created, but the uploaded image could not be removed from Cloudinary.",
        requestId,
      );
    }

     private handleError(error: unknown, res: Response, requestId: string): void {
    // Full error server logs mein (debugging ke liye)
    console.error(`[${requestId}] Chat error:`, error);

    // Zod error (agar service ke andar se aaya)
    if (error instanceof ZodError) {
      this.sendError(res, 400, "VALIDATION_ERROR", "Invalid data", requestId);
      return;
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    const lower = message.toLowerCase();

    // Timeout
    if (lower.includes("timed out")) {
      this.sendError(
        res,
        504,
        "AI_TIMEOUT",
        "AI took too long to respond. Please try again.",
        requestId
      );
      return;
    }

    // Gemini rate limit
    if (lower.includes("rate limit") || lower.includes("429") || lower.includes("quota")) {
      this.sendError(
        res,
        429,
        "AI_RATE_LIMIT",
        "AI service is busy. Please retry in a few seconds.",
        requestId
      );
      return;
    }

    // Gemini API key / config problem
    if (lower.includes("api key") || lower.includes("permission denied")) {
      // ⚠️ User ko mat batao ki key galat hai — internal detail hai
      this.sendError(
        res,
        503,
        "AI_UNAVAILABLE",
        "AI service is temporarily unavailable.",
        requestId
      );
      return;
    }

    // Generic fallback — stack trace kabhi expose mat karo
    this.sendError(
      res,
      500,
      "INTERNAL_ERROR",
      "Something went wrong while processing your message.",
      requestId
    );
  }


  private sendError(
    res: Response,
    status: number,
    code: string,
    message: string,
    requestId: string,
    details?: unknown
  ): void {
    const body: ChatResponseBody = {
      success: false,
      error: { code, message, ...(details ? { details } : {}) },
      // requestId error mein bhi bhejo — support ticket mein kaam aayega
      data: undefined,
    };

    res.status(status).json({ ...body, requestId });
  }

}


export const chatController = new ChatController();