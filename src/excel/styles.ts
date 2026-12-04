/* Palette and formats shared by the Excel sheets. */

import type { Borders, Fill } from "exceljs";

export var MONEY = '#,##0.00;-#,##0.00;-';
export var MONEY_N = '#,##0.00;[Red]-#,##0.00;"-"';

export var NAVY = "FF1F3864", BAND = "FFD9E2F3", SOFT = "FFF4F7FC", GREY = "FFE7E9EC";
/* Tránsito group: amber tone to set it apart from this month's concepts. */
export var TR_TEXT = "FF8A4B0F", TR_HEAD = "FFFBE3C4", TR_SOFT = "FFFFF7EC";

var THIN = { style: "thin" as const, color: { argb: "FFB4BCC8" } };
export var BOX: Partial<Borders> = { top: THIN, left: THIN, bottom: THIN, right: THIN };

export function solid(argb: string): Fill { return { type: "pattern", pattern: "solid", fgColor: { argb: argb } }; }
