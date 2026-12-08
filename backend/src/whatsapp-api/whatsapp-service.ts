import {
    Browsers,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeWASocket,
    useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

type WhatsAppSocket = ReturnType<typeof makeWASocket>;

let sock: WhatsAppSocket | null = null;
let initializing = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;

export async function initWhatsapp() {
    if (initializing || sock) {
        return;
    }

    initializing = true;
    console.log("🔄 WhatsApp initialize ho raha hai...");

    try {
        const { state, saveCreds } = await useMultiFileAuthState('./auth_info');
        const { version, isLatest, error } = await fetchLatestBaileysVersion();

        if (error) {
            console.warn("Baileys latest version lookup failed; using its bundled version.", error);
        } else if (!isLatest) {
            console.warn(`Baileys will connect with supported WhatsApp version ${version.join('.')}.`);
        }

        const currentSock = makeWASocket({
            auth: state,
            version,
            browser: Browsers.macOS('Chrome'),
            logger: pino({ level: 'warn' }),
        });
        sock = currentSock;

        currentSock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log("\n📱 QR Code scan karo (WhatsApp > Linked Devices > Link a Device):");
                qrcode.generate(qr, { small: true });
            }

            if (connection === 'open') {
                reconnectAttempts = 0;
                console.log("✅ WhatsApp successfully connected!");
                console.log(`📞 Logged in as: ${currentSock.user?.name || 'Unknown'} (${currentSock.user?.id})`);
            }

            if (connection === 'close') {
                const disconnectError = lastDisconnect?.error as
                    | { output?: { statusCode?: number } }
                    | undefined;
                const statusCode = disconnectError?.output?.statusCode;
                const reason = lastDisconnect?.error?.message ?? 'Unknown connection error';
                sock = null;

                console.error(`❌ Connection closed. Status: ${statusCode ?? 'unknown'}. ${reason}`);

                if (statusCode === DisconnectReason.loggedOut) {
                    console.error("WhatsApp logged out. Re-link the device to create a new session.");
                    return;
                }

                if (statusCode === 405) {
                    console.error(
                        "WhatsApp rejected the WebSocket handshake (405); no QR was provided. " +
                        "Automatic retry stopped. Check Baileys/WhatsApp compatibility before re-linking.",
                    );
                    return;
                }

                if (reconnectTimer) return;

                const delayMs = Math.min(1000 * 2 ** reconnectAttempts, 30_000);
                reconnectAttempts = Math.min(reconnectAttempts + 1, 5);
                console.log(`🔄 Reconnecting in ${delayMs / 1000}s...`);

                reconnectTimer = setTimeout(() => {
                    reconnectTimer = null;
                    void initWhatsapp().catch((reconnectError) => {
                        console.error("❌ WhatsApp reconnect initialization failed:", reconnectError);
                    });
                }, delayMs);
            }
        });

        currentSock.ev.on('creds.update', saveCreds);
    } finally {
        initializing = false;
    }
}


export async function sendMessage(phoneNumber: unknown, message: string) {
    if (!sock) {
        throw new Error("❌ WhatsApp service initialized nahi hai!");
    }

    if (!sock.user) {
        throw new Error("❌ WhatsApp connected nahi hai! QR code scan karo.");
    }

    if (typeof phoneNumber !== "string" && typeof phoneNumber !== "number") {
        throw new Error("Phone number 10-digit Indian mobile number hona chahiye.");
    }

    const rawNumber = String(phoneNumber).trim();
    if (!/^[\d\s()-]+$/.test(rawNumber)) {
        throw new Error("Phone number me sirf digits, spaces, hyphen ya parentheses hone chahiye.");
    }

    const localNumber = rawNumber.replace(/\D/g, "");
    if (!/^\d{10}$/.test(localNumber)) {
        throw new Error("Phone number exactly 10 digits ka hona chahiye, country code ke bina.");
    }

    const internationalNumber = `91${localNumber}`;
    const jid = `${internationalNumber}@s.whatsapp.net`;
    const contacts = await sock.onWhatsApp(jid);
    const whatsappContact = contacts?.find((contact) => Boolean(contact.exists));

    if (!whatsappContact) {
        throw new Error(`+91${localNumber} number WhatsApp par registered nahi hai.`);
    }

    try {
        await sock.sendMessage(whatsappContact.jid || jid, { text: message });

        console.log(`✅ Message successfully sent to +91${localNumber}`);
        return { success: true, message: "Message sent" };
    } catch (error: unknown) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`❌ Failed to send message to +91${localNumber}:`, reason);
        throw new Error(`Message send karne me error: ${reason}`);
    }
}