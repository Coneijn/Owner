'use server';

import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'crypto';
import { getAdminUser, getSessionUser } from '@/lib/admin-auth';

const s3 = new S3Client({
  region: process.env.AWS_REGION!,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Public funnels still upload without a session:
// - resumes: /hiring
// - properties: seller funnel ImageUpload (default folder)
const PUBLIC_UPLOAD_FOLDERS = new Set(['properties', 'resumes']);
const ADMIN_UPLOAD_FOLDERS = new Set(['sources', 'course-media']);

export async function getPresignedUrl(fileType: string, folder: string = 'properties') {
  if (ADMIN_UPLOAD_FOLDERS.has(folder)) {
    const admin = await getAdminUser();
    if (!admin) {
      throw new Error('Unauthorized');
    }
  } else if (!PUBLIC_UPLOAD_FOLDERS.has(folder)) {
    const user = await getSessionUser();
    if (!user) {
      throw new Error('Unauthorized');
    }
  }

  const fileExtension = fileType.split('/')[1];
  const fileName = `${folder}/${crypto.randomUUID()}.${fileExtension}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_BUCKET_NAME!,
    Key: fileName,
    ContentType: fileType,
  });

  const signedUrl = await getSignedUrl(s3, command, { expiresIn: 60 });
  const publicUrl = `https://${process.env.AWS_BUCKET_NAME}.s3.amazonaws.com/${fileName}`;

  return { signedUrl, publicUrl };
}
