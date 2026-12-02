'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const SUSPICIOUS_NAME_PATTERN =
  /(https?:\/\/|www\.|bit\.ly|tinyurl|t\.me|goo\.gl|cutt\.ly|shorturl|@|\.[a-z]{2,}\/)/i

function validatePersonName(value: string, label: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return `${label} is required.`
  }
  if (trimmed.length > 50) {
    return `${label} must be 50 characters or fewer.`
  }
  if (SUSPICIOUS_NAME_PATTERN.test(trimmed)) {
    return `Please enter a valid ${label.toLowerCase()}.`
  }
  return null
}

export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = ((formData.get('email') as string | null) ?? '').trim()
  const password = (formData.get('password') as string | null) ?? ''
  const captchaToken = ((formData.get('captcha_token') as string | null) ?? '').trim()

  if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
    return { error: 'Please complete the security verification and try again.' }
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  })

  if (error) {
    return { error: error.message }
  }

  // Determine where to redirect based on the user's role
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const { data: dbUser } = await supabase.from('users').select('is_admin').eq('id', user.id).single()
    if (dbUser?.is_admin) {
      redirect('/admin/dashboard')
    }
  }

  // Use a query parameter redirect or default to home/profile
  const next = formData.get('next') as string | null
  redirect(next || '/profile')
}

export async function signup(formData: FormData) {
  const honeypot = ((formData.get('website') as string | null) ?? '').trim()
  if (honeypot) {
    return { error: 'Registration failed. Please try again.' }
  }

  const firstName = ((formData.get('first_name') as string | null) ?? '').trim()
  const lastName = ((formData.get('last_name') as string | null) ?? '').trim()
  const email = ((formData.get('email') as string | null) ?? '').trim()
  const password = (formData.get('password') as string | null) ?? ''
  const captchaToken = ((formData.get('captcha_token') as string | null) ?? '').trim()

  const firstNameError = validatePersonName(firstName, 'First name')
  if (firstNameError) return { error: firstNameError }

  const lastNameError = validatePersonName(lastName, 'Last name')
  if (lastNameError) return { error: lastNameError }

  if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
    return { error: 'Please complete the security verification and try again.' }
  }

  const supabase = await createClient()
  const origin = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      ...(captchaToken ? { captchaToken } : {}),
      data: {
        first_name: firstName,
        last_name: lastName,
      },
    },
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
