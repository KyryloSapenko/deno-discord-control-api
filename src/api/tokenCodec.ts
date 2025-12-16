const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

async function importAesKey(secret: string): Promise<CryptoKey> {
    if (!secret) throw new Error("BOT_TOKEN_KEY is required");
    // Normalize arbitrary-length, arbitrary-character secrets into a 256-bit key via SHA-256.
    const hash = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
    return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encodeBotToken(token: string, secret: string): Promise<string> {
    const key = await importAesKey(secret);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(token));
    const combined = new Uint8Array(iv.byteLength + cipher.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(cipher), iv.byteLength);
    return toBase64(combined);
}

export async function decodeBotToken(encoded: string, secret: string): Promise<string> {
    const key = await importAesKey(secret);
    const payload = fromBase64(encoded);
    const iv = payload.slice(0, 12);
    const ciphertext = payload.slice(12);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return decoder.decode(plain);
}
