// Type-level check, run by `npm run typecheck` (never executed): the PdfTheme
// derived from the field registry still holds the 1.3 interface, field for
// field, with the same types. The one deliberate change: pageSize narrows from
// string to the sizes it accepts. Fields added since (1.5) are listed below.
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

type Added15 =
  | "textColor" | "mutedColor" | "surfaceColor" | "ruleColor" | "headingFont" | "titleHeadingInBody" | "bareFirstPage"
  | `${"header" | "footer"}${"Left" | "Center" | "Right"}` | "sectionLevel" | "headerRule" | "footerRule"
  | `running${"FontSize" | "Color" | "Case" | "LetterSpacing"}`
  | `h${1 | 2 | 3 | 4}${"Size" | "Weight" | "Color" | "Case" | "LetterSpacing" | "Decoration"}`
  | `cover${"Template" | "Eyebrow" | "Header" | "Footer" | "Background" | "ImagePath"}`
  | "listNumberStyle" | "bulletStyle" | "tableStyle" | "tableHeader" | "tableHeaderCase" | "quoteStyle" | "calloutStyle"
  | "codeStyle" | "ruleStyle" | "tocDepth" | "tocStyle" | "imageCaptions" | "language" | "hyphenation" | "customCss" | "pageBackground";
type Added16 = `severity${"Critical" | "High" | "Moderate" | "Low"}` | "cardColors" | `cardColor${1 | 2 | 3}`;
type Added17 = "linkColor" | "internalLinks" | "appendixTitle" | "appendixHiddenProperties" | "footnotes";
type Added23 = "imageCompression";

export const sameAs13: Equal<Expand<Omit<PdfTheme, Added15 | Added16 | Added17 | Added23>>, Expand<PdfTheme13>> = true;
// Not `any`: a collapsed type would satisfy the line above.
export const notAny: Equal<PdfTheme["watermarkOpacity"], string> = false;
