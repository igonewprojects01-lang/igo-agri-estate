/** Enquiries from the site open a WhatsApp chat with this number (country code first, digits only). */
export const WHATSAPP_NUMBER = '918925915569';
export const WHATSAPP_DISPLAY = '+91 89259 15569';
export const whatsappUrl = (text: string) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
