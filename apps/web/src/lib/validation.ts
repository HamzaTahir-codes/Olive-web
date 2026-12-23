import { z } from 'zod';

// Copy from USER_FLOWS §6.3
export const emailField = z.string().trim().min(1, 'Enter your email.').email('Enter an email like name@example.com.');
export const newPasswordField = z
  .string()
  .min(8, 'Use at least 8 characters, including a number.')
  .max(128)
  .regex(/[0-9]/, 'Use at least 8 characters, including a number.')
  .regex(/[A-Za-z]/, 'Include at least one letter.');

export const addressSchema = z.object({
  name: z.string().trim().min(1, 'Enter your full name.').max(100),
  phone: z.string().trim().min(7, 'Enter a phone number so the carrier can reach you.').max(30),
  country: z.string().trim().length(2, 'Choose a country.'),
  line1: z.string().trim().min(1, 'Enter your address line 1.').max(200),
  line2: z.string().trim().max(200).optional().or(z.literal('')),
  city: z.string().trim().min(1, 'Enter your city.').max(100),
  state: z.string().trim().max(100).optional().or(z.literal('')),
  postalCode: z.string().trim().min(3, 'Enter a valid ZIP code.').max(20),
  label: z.string().trim().max(50).optional().or(z.literal('')),
});
export type AddressFormValues = z.infer<typeof addressSchema>;
