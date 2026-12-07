// Type-level check, run by `npm run typecheck` (never executed): the PdfTheme
// derived from the field registry is the 1.3 interface, field for field. The
// one deliberate change: pageSize narrows from string to the sizes it accepts.
import type { CustomFont, PdfTheme, PageSize } from "../src/schema";

interface PdfTheme13 {
  id: string;
  name: string;
  builtin?: boolean;
  primaryColor: string;
  accentColor: string;
  logoPath: string;
  showCover: boolean;
  showToc: boolean;
  tocTitle: string;
  subtitle: string;
  coverInfoFields: string[];
  showHeaderLogo: boolean;
  headerLogoHeight: string;
  headerText: string;
  showPagination: boolean;
  paginationFormat: string;
  footerText: string;
  urlDisplay: "off" | "inline" | "footnote";
  numberHeadings: boolean;
  showLegal: boolean;
  legalTitle: string;
  legalText: string;
  bodyFont: string;
  codeFont: string;
  bodyFontSize: string;
  customFonts: CustomFont[];
  pageSize: PageSize;
  orientation: "portrait" | "landscape";
  margins: { top: string; right: string; bottom: string; left: string };
  pageBreakBeforeH1: boolean;
  pageBreakBeforeH2: boolean;
  pageBreakBeforeH3: boolean;
  includeMetadata: boolean;
  classificationText: string;
  classificationColor: string;
  watermarkText: string;
  watermarkColor: string;
  watermarkOpacity: number;
  watermarkFontSize: string;
  watermarkRotation: number;
}

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expand<T> = { [K in keyof T]: T[K] };

export const sameAs13: Equal<Expand<PdfTheme>, Expand<PdfTheme13>> = true;
// Not `any`: a collapsed type would satisfy the line above.
export const notAny: Equal<PdfTheme["watermarkOpacity"], string> = false;
