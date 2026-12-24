import QRCode from 'qrcode';
import { StoreSettings } from '../types/tokoku';

function tlv(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * CRC16-CCITT (0xFFFF initial, polynomial 0x1021) required by EMVCo / ASPI QRIS standard.
 */
export function computeCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function sanitizeAscii(value: string, maxLen: number): string {
  return value
    .replace(/[^a-zA-Z0-9\s\-./]/g, '')
    .trim()
    .slice(0, maxLen);
}

export interface QrisParams {
  settings: Pick<
    StoreSettings,
    'storeName' | 'merchantCity' | 'nmid' | 'merchantPan' | 'merchantCategoryCode'
  >;
  amount: number;
  orderNumber: string;
  paymentRef: string;
}

/**
 * Builds a dynamic EMVCo / ASPI QRIS payload string embedding the exact IDR amount
 * and order reference, sealed with a valid CRC16 checksum.
 */
export function buildDynamicQrisPayload(params: QrisParams): string {
  const merchantName = sanitizeAscii(params.settings.storeName.toUpperCase(), 25) || 'TOKOKU SNACK';
  const merchantCity = sanitizeAscii(params.settings.merchantCity.toUpperCase(), 15) || 'JAKARTA';
  const pan = params.settings.merchantPan.replace(/[^0-9]/g, '').slice(0, 19) || '936005030000084921';
  const mcc = /^\d{4}$/.test(params.settings.merchantCategoryCode)
    ? params.settings.merchantCategoryCode
    : '5411';
  const nmid = sanitizeAscii(params.settings.nmid.toUpperCase(), 25) || 'ID1026000084921';
  const ref = sanitizeAscii(params.paymentRef.toUpperCase(), 25) || sanitizeAscii(params.orderNumber.toUpperCase(), 25);

  const merchantAccountInfo = tlv(
    '26',
    tlv('00', 'ID.CO.QRIS.WWW') +
      tlv('01', pan) +
      tlv('02', nmid) +
      tlv('03', 'UMI'),
  );

  const additionalData = tlv('62', tlv('01', ref));

  const bodyWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') + // 12 = Dynamic QRIS
    merchantAccountInfo +
    tlv('52', mcc) +
    tlv('53', '360') + // ISO 4217 currency code for IDR
    tlv('54', String(Math.max(1, Math.round(params.amount)))) +
    tlv('58', 'ID') +
    tlv('59', merchantName) +
    tlv('60', merchantCity) +
    tlv('61', '10110') +
    additionalData +
    '6304';

  const crc = computeCrc16Ccitt(bodyWithoutCrc);
  return bodyWithoutCrc + crc;
}

export async function renderQrisDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: {
      dark: '#1C1B19',
      light: '#FFFFFF',
    },
  });
}

export interface ParsedQris {
  merchantName: string;
  merchantCity: string;
  amount: number | null;
  paymentRef: string;
  isDynamic: boolean;
  crcValid: boolean;
}

function parseTlvMap(raw: string): Record<string, string> {
  const tags: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= raw.length) {
    const tag = raw.slice(i, i + 2);
    const len = parseInt(raw.slice(i + 2, i + 4), 10);
    if (Number.isNaN(len) || len < 0 || i + 4 + len > raw.length) break;
    tags[tag] = raw.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return tags;
}

/**
 * Parses an EMVCo / ASPI QRIS payload string starting with "000201".
 * Returns null when the input is not a QRIS payload.
 */
export function parseQrisPayload(raw: string): ParsedQris | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('000201') || trimmed.length < 20) return null;

  const tags = parseTlvMap(trimmed);
  if (!tags['59'] && !tags['26'] && !tags['51']) return null;

  const additional = tags['62'] ? parseTlvMap(tags['62']) : {};
  const amountVal = tags['54'] ? Number(tags['54']) : NaN;

  let crcValid = false;
  if (trimmed.length >= 8 && trimmed.slice(-8, -4) === '6304') {
    const expected = computeCrc16Ccitt(trimmed.slice(0, -4));
    crcValid = trimmed.slice(-4).toUpperCase() === expected;
  }

  return {
    merchantName: tags['59'] || 'Merchant QRIS',
    merchantCity: tags['60'] || '',
    amount: Number.isFinite(amountVal) && amountVal > 0 ? amountVal : null,
    paymentRef: additional['01'] || additional['05'] || '',
    isDynamic: tags['01'] === '12',
    crcValid,
  };
}
