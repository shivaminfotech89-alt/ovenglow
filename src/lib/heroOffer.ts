import { Banner, Coupon, StoreSettings } from '../types';
import { formatRupees } from './pricing';

/**
 * What a hero slide actually advertises.
 *
 * One function, used by the shop front and by the admin's preview of it. They
 * each worked this out for themselves before, which is the arrangement where a
 * screen can tell the shop one figure while the website shows another -- and
 * "I set 999 and the banner says 1000" is exactly what that looks like from the
 * outside. Whatever this returns is what both show, or neither does.
 */
export interface ResolvedOffer {
  /** The sentence the shop front prints, or null when the slide has no offer. */
  text: string | null;
  /** The code to print beside it, when the offer came from a coupon. */
  code?: string;
  /**
   * Something the shop should know before a customer sees it: a code that
   * matches no coupon, or a figure typed by hand that nothing keeps in step.
   */
  warning?: string;
}

/** What a coupon is worth, said the way a customer would say it. */
export function describeCoupon(coupon: Coupon): string {
  const amount =
    coupon.discountType === 'percentage'
      ? `${coupon.discountValue}% off`
      : `${formatRupees(coupon.discountValue)} off`;
  return coupon.minPurchase > 0
    ? `${amount} on orders over ${formatRupees(coupon.minPurchase)}`
    : amount;
}

/** A rupee figure written into free text: ₹999, ₹1,000, Rs 999, "999 off". */
const HAND_TYPED_FIGURE = /(?:₹|rs\.?\s*)\s*\d[\d,]*/i;

/**
 * Which of the three a slide is advertising.
 *
 * `offerKind` says so outright on a slide written since it existed. Older
 * slides are read from what they have: a code means a coupon, text means text.
 */
function kindOf(slide: Pick<Banner, 'offerKind' | 'couponCode' | 'offerText'>) {
  if (slide.offerKind) return slide.offerKind;
  if (slide.couponCode?.trim()) return 'coupon';
  if (slide.offerText?.trim()) return 'text';
  return 'none';
}

export function resolveHeroOffer(
  slide: Pick<Banner, 'offerKind' | 'couponCode' | 'offerText'>,
  coupons: Coupon[],
  settings: Pick<StoreSettings, 'freeDeliveryThreshold'>,
): ResolvedOffer {
  switch (kindOf(slide)) {
    case 'coupon': {
      const wanted = slide.couponCode?.trim().toUpperCase() ?? '';
      const coupon = coupons.find((c) => c.code.toUpperCase() === wanted);
      if (!coupon) {
        // Nothing is advertised rather than a half-offer, and the admin is
        // told why: a slide quietly dropping its discount is the failure this
        // whole module exists to make visible.
        return {
          text: null,
          warning: wanted
            ? `No coupon has the code ${wanted}, so this slide advertises nothing.`
            : 'Pick a coupon, or choose another kind of offer.',
        };
      }
      if (!coupon.isActive) {
        return {
          text: describeCoupon(coupon),
          code: coupon.code,
          warning: `${coupon.code} is switched off in Coupons, so a customer typing it is refused.`,
        };
      }
      return { text: describeCoupon(coupon), code: coupon.code };
    }

    /*
     * Read from Settings every time it is rendered, never copied into the
     * slide. The slide that shipped with the shop said "over ₹499" in plain
     * text, so changing the threshold in Settings changed the checkout and left
     * the banner advertising the old figure.
     */
    case 'delivery':
      return {
        text: `Free delivery on orders over ${formatRupees(settings.freeDeliveryThreshold)}`,
      };

    case 'text': {
      const text = slide.offerText?.trim() ?? '';
      return {
        text: text || null,
        warning: HAND_TYPED_FIGURE.test(text)
          ? 'This amount is typed by hand. It will not change when you change a coupon or the free-delivery threshold.'
          : undefined,
      };
    }

    default:
      return { text: null };
  }
}
