/** The ten digits people know, whether or not it was saved with +91 or a leading 0. */
export function localNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function formatPhone(phone: string) {
  const digits = localNumber(phone);
  return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : phone;
}
