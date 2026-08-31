import { z } from 'zod';

/** Params the client uses to POST directly to Cloudinary's upload endpoint. */
export interface CloudinarySignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  uploadUrl: string;
}

export const uploadSignatureRequestSchema = z.object({
  kind: z.literal('meal').default('meal'),
});

export type UploadSignatureRequestDto = z.infer<typeof uploadSignatureRequestSchema>;
