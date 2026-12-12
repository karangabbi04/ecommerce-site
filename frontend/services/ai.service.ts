import { api } from "@/lib/api";

export interface AIConversationMessage {
  role: "user" | "model";
  content: string;
}

export interface AIProductData {
  id: string;
  name: string;
  description: string;
  tag?: string;
  price: number;
  oldPrice?: number | null;
  stock?: number;
  status?: string;
  categoryId?: string;
  category?: string;
  images: string[];
}

export interface AIChatResponse {
  reply: string;
  actions: Array<{
    function: string;
    args: Record<string, unknown>;
    product?: AIProductData;
    products?: unknown[];
  }> | null;
  requestId: string;
  uploadedImageUrl?: string;
}


export type EnhancePayload = {
  name: string;
  description: string;
  category: string;
};

type EnhanceResponse = {
  description: string;
  longDescription: string;
  suggestedTags: string[];
};



export const aiService = {
  async enhanceProductDescription(payload: EnhancePayload): Promise<EnhanceResponse> {
    const response = await api.post(`/ai/generate-product-description`, payload, {
      headers: {
        "Content-Type": "application/json",
      },
      withCredentials: true,
    });

    const data = response.data;

    if (response.status < 200 || response.status >= 300) {
      throw new Error(data?.message || "AI enhancement failed");
    }

    return data.data;
  },
};

export const  aiAssistant ={

  async chatWithAdminAssistant(
    message: string,
    conversationHistory: AIConversationMessage[],
    image?: File,
  ): Promise<AIChatResponse> {
    const formData = new FormData();
    formData.append("message", message);
    formData.append("conversationHistory", JSON.stringify(conversationHistory));
    if (image) formData.append("image", image);

    const response = await api.post(`/admin/ai`, formData, {
      withCredentials: true,
    });

    const data = response.data;

    if (response.status < 200 || response.status >= 300) {
      throw new Error(data?.message || "AI chat failed");
    }

    return data.data;
  }
};