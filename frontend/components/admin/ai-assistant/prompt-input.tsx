
import React, { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { ArrowUpIcon, PlusIcon, XIcon } from 'lucide-react'


interface PromptInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  image: File | null;
  onImageChange: (image: File | null) => void;
}

export default function PromptInput({
  value,
  onChange,
  onSubmit,
  disabled = false,
  image,
  onImageChange,
}: PromptInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  useEffect(() => {
    if (!image) {
      setImagePreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(image);
    setImagePreviewUrl(previewUrl);

    return () => URL.revokeObjectURL(previewUrl);
  }, [image]);

  const acceptImage = (file: File | null) => {
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("Choose a JPEG, PNG, or WebP image.");
      onImageChange(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be 5 MB or smaller.");
      onImageChange(null);
      return;
    }

    setImageError(null);
    onImageChange(file);
  };

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    acceptImage(event.target.files?.[0] ?? null);
    event.target.value = "";
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageItem = Array.from(event.clipboardData.items).find((item) =>
      item.type.startsWith("image/"),
    );
    const file = imageItem?.getAsFile();
    if (!file) return;

    event.preventDefault();
    const extension = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
    const pastedFile = new File(
      [file],
      file.name || `pasted-image-${Date.now()}.${extension}`,
      { type: file.type },
    );
    acceptImage(pastedFile);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Choose a product image"
        onChange={handleImageChange}
      />
      {image && imagePreviewUrl && (
        <div className="mb-2 flex items-center gap-2 rounded-md border p-2">
          <div
            role="img"
            aria-label={`Preview of ${image.name}`}
            className="h-12 w-12 shrink-0 rounded bg-cover bg-center"
            style={{ backgroundImage: `url("${imagePreviewUrl}")` }}
          />
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={image.name}>
            {image.name}
          </span>
          <InputGroupButton
            size="icon-sm"
            variant="ghost"
            className="rounded-full"
            aria-label="Remove attached image"
            disabled={disabled}
            onClick={() => onImageChange(null)}
          >
            <XIcon />
          </InputGroupButton>
        </div>
      )}
      {imageError && (
        <p className="mb-2 text-xs text-destructive" role="alert">
          {imageError}
        </p>
      )}
      <InputGroup>
        <InputGroupTextarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Ask the store assistant..."
          className="min-h-11 max-h-30 p-3"
          disabled={disabled}
          aria-label="Message the AI assistant"
        />
        <InputGroupAddon align="block-end">
          <InputGroupButton
            size="icon-sm"
            variant="outline"
            className="rounded-full"
            aria-label="Attach files"
            disabled={disabled}
            title="Attach a product image"
            onClick={() => fileInputRef.current?.click()}
          >
            <PlusIcon />
          </InputGroupButton>
          <InputGroupButton
            type="submit"
            size="icon-sm"
            variant="default"
            className="ml-auto rounded-full"
            disabled={disabled || !value.trim()}
            aria-label="Send message"
          >
            <ArrowUpIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}


