// lib/user-actions.ts
'use server';

import { auth, signOut } from '@/auth';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import crypto from 'crypto';
import { 
  generateTwoFactorSecret, 
  generateQrFromSecret, 
  verifyTwoFactorToken 
} from '@/lib/otp';
import { getAdminUser, getSessionUser } from '@/lib/admin-auth';

async function requireAdminAction() {
  const admin = await getAdminUser();
  if (!admin) return { error: 'No autorizado' as const };
  return null;
}

export async function updateAgentProfile(id: string, data: { agentImage: string }) {
  const user = await getSessionUser();
  if (!user) {
    throw new Error('No autorizado');
  }

  const profile = await prisma.agentProfile.findUnique({
    where: { id },
    select: { userId: true },
  });
  if (!profile || (user.role !== 'ADMIN' && profile.userId !== user.id)) {
    throw new Error('No autorizado');
  }

  await prisma.agentProfile.update({
    where: { id },
    data: {
      agentImage: data.agentImage,
    },
  });
}
// ==========================================
// 1. CAMBIAR MI CONTRASEÑA
// ==========================================
export async function changePassword(formData: FormData) {
  const session = await auth();
  if (!session?.user?.email) return { error: 'No autorizado' };

  const currentPassword = formData.get('currentPassword') as string;
  const newPassword = formData.get('newPassword') as string;
  const confirmPassword = formData.get('confirmPassword') as string;

  if (newPassword !== confirmPassword) {
    return { error: 'Las nuevas contraseñas no coinciden.' };
  }

  if (newPassword.length < 6) {
    return { error: 'La contraseña debe tener al menos 6 caracteres.' };
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  if (!user) return { error: 'Usuario no encontrado.' };

  const passwordsMatch = await bcrypt.compare(currentPassword, user.password);
  if (!passwordsMatch) {
    return { error: 'La contraseña actual es incorrecta.' };
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  
  await prisma.user.update({
    where: { email: session.user.email },
    data: { 
      password: hashedPassword,
      forcePasswordChange: false // <-- AÑADIDO: Libera al usuario del primer paso de Onboarding
    },
  });

  revalidatePath('/admin/user_settings');
  return { success: true };
}

// ==========================================
// 2. CREAR USUARIO 
// ==========================================
export async function createUser(formData: FormData) {
  const unauthorized = await requireAdminAction();
  if (unauthorized) return unauthorized;
  
  const name = formData.get('name') as string;
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  
  // Obtenemos el valor exacto del select ('admin', 'seller', 'agent')
  const rawRole = formData.get('role') as string; 
  
  // A nivel base de datos (modelo User), el rol sigue siendo ADMIN o USER
  const baseRole = (rawRole === 'admin' ? 'ADMIN' : 'USER') as Role;

  if (!email || !password || !name) return { error: 'Todos los campos son obligatorios.' };

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) return { error: 'El correo ya está registrado.' };

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: baseRole, 
        
        // 👇 CREACIÓN CONDICIONAL DE PERFILES (El Admin queda exento)
        ...(rawRole === 'agent' && {
          agentProfile: {
            create: { agentName: name }
          }
        }),
        ...(rawRole === 'seller' && {
          sellerProfile: {
            create: { 
              sellerName: name,
              sellerType: 'OWNER' // Por defecto lo asignamos como OWNER
            }
          }
        }),
        // Si rawRole === 'admin', simplemente no se ejecuta ninguna de las dos 
        // y se crea un User normal con role: ADMIN.
        ...(rawRole === 'buyer' && {
          buyerProfile: {
            create: {
              firstName: name.trim().split(' ')[0] || 'buyer', // Toma la primera palabra
              lastName: name.trim().split(' ').slice(1).join(' ') || ''
            }
          }
        }),
        ...(rawRole === 'renter' && {
          renterProfile: {
            create: {
              RenterName: name
            }
          }
        }),

      },
    });
  } catch (error) {
    console.error(error);
    return { error: 'Error al crear usuario en base de datos.' };
  }

  revalidatePath('/admin/user_settings');
  return { success: true, tempPassword: password }; 
}
// ==========================================
// 3. ELIMINAR USUARIO
// ==========================================
export async function deleteUser(userId: string) {
  const admin = await getAdminUser();
  if (!admin) return { error: 'No autorizado' };

  try {
    const userToDelete = await prisma.user.findUnique({ where: { id: userId } });
    if (userToDelete?.email === admin.email) {
        return { error: 'No puedes eliminar tu propia cuenta desde aquí.' };
    }

    await prisma.user.delete({
      where: { id: userId },
    });
    
    revalidatePath('/admin/user_settings');
    return { success: true };
  } catch (error) {
    return { error: 'Error al eliminar usuario.' };
  }
}

// ==========================================
// 4. RESETEAR PASSWORD 
// ==========================================
export async function resetUserPassword(userId: string) {
  const unauthorized = await requireAdminAction();
  if (unauthorized) return unauthorized;

  const newRawPassword = Math.random().toString(36).slice(-8) + Math.floor(Math.random() * 100);
  const hashedPassword = await bcrypt.hash(newRawPassword, 10);

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { 
        password: hashedPassword,
        forcePasswordChange: true // <-- AÑADIDO: Lo obliga a cambiarla cuando vuelva a entrar
      },
    });
    
    revalidatePath('/admin/user_settings');
    return { success: true, newPassword: newRawPassword };
  } catch (error) {
    console.error(error);
    return { error: 'Error al restablecer la contraseña.' };
  }
}

// ==========================================
// 5. GESTIÓN 2FA 
// ==========================================
export async function setupTwoFactor() {
  const session = await auth();
  if (!session?.user?.email) throw new Error("No autorizado");

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { twoFactorSecret: true, role: true }
  });

  let secret = user?.twoFactorSecret;
  let qrCodeUrl = '';

  if (secret) {
    qrCodeUrl = await generateQrFromSecret(session.user.email, secret, user?.role);
  } else {
    const generated = await generateTwoFactorSecret(session.user.email, user?.role);
    secret = generated.secret;
    qrCodeUrl = generated.qrCodeUrl;

    await prisma.user.update({
      where: { email: session.user.email },
      data: { twoFactorSecret: secret }
    });
  }

  return { secret, qrCodeUrl };
}

export async function confirmTwoFactor(token: string) {
    const session = await auth();
    if (!session?.user?.email) return { error: "No autorizado" };
  
    const user = await prisma.user.findUnique({ 
      where: { email: session.user.email } 
    });
  
    if (!user?.twoFactorSecret) return { error: "Configuración no iniciada" };
  
    const isValid = verifyTwoFactorToken(token, user.twoFactorSecret);
  
    if (isValid) {
      await prisma.user.update({
        where: { email: session.user.email },
        data: { isTwoFactorEnabled: true }
      });
      revalidatePath('/admin/user_settings');
      return { success: true };
    } else {
      return { error: "Código inválido. Intenta de nuevo." };
    }
}

export async function disableTwoFactor() {
  const session = await auth();
  if (!session?.user?.email) return { error: "No autorizado" };

  try {
    await prisma.user.update({
      where: { email: session.user.email },
      data: { 
        isTwoFactorEnabled: false,
        twoFactorSecret: null 
      }
    });

    revalidatePath('/admin/user_settings');
    return { success: true };
  } catch (error) {
    return { error: "Error al desactivar 2FA." };
  }
}
export async function registerWebUser(prevState: any, formData: FormData) {
  try {
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const phone = formData.get('phone') as string;
    const password = formData.get('password') as string;
    
    // Capturamos los nuevos campos
    const downPayment = formData.get('downPayment') as string;
    const zipCode = formData.get('zipCode') as string;

    if (!email || !password || !name || !phone) {
      return { error: 'Todos los campos son obligatorios.' };
    }

    // 1. Validar que el correo no exista en BD
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return { error: 'El correo electrónico ya está registrado.' };
    }

    // 2. Enviar datos al Inbound Webhook de GoHighLevel
    try {
      const ghlWebhookUrl = "https://services.leadconnectorhq.com/hooks/sD7ANbPAIA28p65ZSvJl/webhook-trigger/1e04ebc2-f662-4524-9afa-dcb9b8c4b943";
      
      await fetch(ghlWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: name.split(' ')[0] || '', 
          last_name: name.split(' ').slice(1).join(' ') || '',
          full_name: name,
          email: email.toLowerCase(),
          phone: phone,
          down_payment: downPayment,
          zip_code: zipCode,
          source: 'Dueño a Dueño Web Signup'
        }),
      });
      console.log(`[GHL] Datos enviados exitosamente para: ${email}`);
    } catch (webhookError) {
      console.error('[GHL] Error enviando al webhook:', webhookError);
      // No retornamos el error para no bloquear la creación de la cuenta si GHL llega a fallar
    }

    // 3. Encriptar contraseña
    const hashedPassword = await bcrypt.hash(password, 10);

    // 4. Crear el usuario y su perfil anidado (WebuserProfile)
    await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        role: 'USER', 
        webuserProfile: {
          create: {
            phone: phone,
          }
        }
      }
    });

    return { success: true, message: 'Cuenta creada exitosamente.' };
  } catch (error) {
    console.error('Error registrando usuario web:', error);
    return { error: 'Ocurrió un error al crear la cuenta. Intenta de nuevo.' };
  }
}
// ==========================================
// CERRAR SESIÓN (SERVER ACTION)
// ==========================================
export async function logoutAction() {
  await signOut({ redirectTo: '/' });
}

// ==========================================
// 6. ENVIAR MAGIC LINK DE RESETEO (ADMIN)
// ==========================================
export async function sendAdminMagicLink(userId: string) {
  const unauthorized = await requireAdminAction();
  if (unauthorized) return unauthorized;

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!targetUser) return { error: 'Usuario no encontrado.' };

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); 

    await prisma.verificationToken.create({
      data: {
        identifier: targetUser.email,
        token: token,
        expires: expiresAt
      }
    });

    const recoveryUrl = `${process.env.AUTH_URL}/reset-password/${token}`;
    const ghlRecoveryWebhookUrl = "https://services.leadconnectorhq.com/hooks/sD7ANbPAIA28p65ZSvJl/webhook-trigger/91a3c262-5ff7-4a96-9699-2a47ad3c2d7d"; 
    
    await fetch(ghlRecoveryWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: targetUser.email,
        name: targetUser.name,
        magic_link: recoveryUrl,
        action_type: 'PASSWORD_RECOVERY_ADMIN'
      }),
    });

    return { success: true, message: `Magic Link enviado a ${targetUser.email}` };
  } catch (error) {
    console.error("Error al enviar Magic Link:", error);
    return { error: 'Ocurrió un error al enviar el enlace.' };
  }
}

// ==========================================
// 7. ACTUALIZAR NOMBRE DE USUARIO (ADMIN)
// ==========================================
export async function updateUserName(userId: string, newName: string) {
  const unauthorized = await requireAdminAction();
  if (unauthorized) return unauthorized;

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { name: newName },
    });
    revalidatePath('/admin/team_management');
    return { success: true };
  } catch (error) {
    console.error("Error al actualizar nombre:", error);
    return { error: 'Ocurrió un error al actualizar el nombre.' };
  }
}