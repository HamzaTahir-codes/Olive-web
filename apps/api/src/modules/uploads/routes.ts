import type { FastifyInstance } from 'fastify';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createId } from '@paralleldrive/cuid2';
import { z } from 'zod';
import type { Config } from '../../config';
import { js, parse } from '../../lib/http';
import { AppError, forbidden } from '../../lib/errors';
import { authUser, requireAuth } from '../../plugins/auth';

export const ALLOWED_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
} as const;

export const MAX_BYTES: Record<'product' | 'logo' | 'banner' | 'avatar', number> = {
  product: 10 * 1024 * 1024,
  banner: 8 * 1024 * 1024,
  logo: 2 * 1024 * 1024,
  avatar: 2 * 1024 * 1024,
};

export const PresignBody = z
  .object({
    contentType: z.enum(Object.keys(ALLOWED_TYPES) as [keyof typeof ALLOWED_TYPES, ...(keyof typeof ALLOWED_TYPES)[]], {
      message: 'Unsupported content type (allowed: jpeg, png, webp, avif)',
    }),
    kind: z.enum(['product', 'logo', 'banner', 'avatar']),
    /** bytes; when provided it is signed into the URL so S3 rejects other sizes */
    contentLength: z.number().int().positive().optional(),
  })
  .superRefine((b, ctx) => {
    if (b.contentLength && b.contentLength > MAX_BYTES[b.kind])
      ctx.addIssue({
        code: 'custom',
        path: ['contentLength'],
        message: `File too large (max ${MAX_BYTES[b.kind] / 1024 / 1024}MB for ${b.kind})`,
      });
  });

/**
 * @param publicFacing presigned URLs are opened by the browser, so they are signed against
 *   S3_PUBLIC_ENDPOINT (e.g. http://localhost:9000) when set; server-side calls use S3_ENDPOINT.
 * Static keys are used only when both S3_ENDPOINT and S3_ACCESS_KEY are set (MinIO); otherwise the
 * AWS SDK default credential chain applies (IRSA on EKS).
 */
export function createS3(config: Config, publicFacing = false) {
  const endpoint = (publicFacing && config.S3_PUBLIC_ENDPOINT) || config.S3_ENDPOINT || undefined;
  const forcePathStyle =
    config.S3_FORCE_PATH_STYLE !== undefined ? ['true', '1'].includes(config.S3_FORCE_PATH_STYLE) : !!config.S3_ENDPOINT;
  const staticCreds =
    config.S3_ENDPOINT && config.S3_ACCESS_KEY && config.S3_SECRET_KEY
      ? { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY }
      : undefined;
  return new S3Client({ region: config.S3_REGION, endpoint, forcePathStyle, credentials: staticCreds });
}

export default async function uploadsRoutes(app: FastifyInstance) {
  const { config } = app.deps;
  let s3: S3Client | null = null;

  app.post(
    '/uploads/presign',
    {
      preHandler: requireAuth,
      schema: { tags: ['uploads'], summary: 'Presigned S3 PUT URL for images', body: js(PresignBody), security: [{ bearerAuth: [] }] },
    },
    async (req) => {
      const body = parse(PresignBody, req.body);
      const user = authUser(req);
      if ((body.kind === 'product' || body.kind === 'logo' || body.kind === 'banner') && user.role === 'CUSTOMER')
        throw forbidden('Only vendors can upload store or product images');
      s3 ??= createS3(config, true);
      const key = `${body.kind}/${user.id}/${createId()}.${ALLOWED_TYPES[body.contentType]}`;
      const cmd = new PutObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: key,
        ContentType: body.contentType,
        ContentLength: body.contentLength,
        CacheControl: 'public, max-age=31536000, immutable',
      });
      const expiresIn = 300;
      let uploadUrl: string;
      try {
        uploadUrl = await getSignedUrl(s3, cmd, { expiresIn });
      } catch (err) {
        req.log.error({ err }, 'presign failed (S3 credentials?)');
        throw new AppError(503, 'UPLOADS_UNAVAILABLE', 'File uploads are temporarily unavailable');
      }
      return {
        uploadUrl,
        publicUrl: `${config.S3_PUBLIC_URL.replace(/\/$/, '')}/${key}`,
        key,
        method: 'PUT',
        headers: { 'Content-Type': body.contentType },
        maxBytes: MAX_BYTES[body.kind],
        expiresIn,
      };
    },
  );
}
