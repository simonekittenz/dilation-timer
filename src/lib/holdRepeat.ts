/**
 * A button that does one thing when tapped and something bigger while it is held: press and hold, and after a
 * moment it does the big thing, then keeps doing it at a steady pace until you let go.
 *
 * Wire `down` to pointerdown, `up` to pointerup / pointercancel / pointerleave, and `click` to click. The click
 * that follows a hold is swallowed, so letting go after holding does not also count as a tap.
 */
export interface HoldRepeat {
	down(): void;
	up(): void;
	click(): void;
}

export function createHoldRepeat(options: {
	/** A quick tap. */
	onTap: () => void;
	/** Once the hold has begun, and again every `repeatMs` for as long as it lasts. */
	onHold: () => void;
	/** Tells when holding starts and stops (for showing "+ 5 min" on the button). */
	onHolding?: (holding: boolean) => void;
	holdMs?: number;
	repeatMs?: number;
}): HoldRepeat {
	const { onTap, onHold, onHolding, holdMs = 450, repeatMs = 650 } = options;
	let start: ReturnType<typeof setTimeout> | undefined;
	let repeat: ReturnType<typeof setInterval> | undefined;
	let held = false;

	function stop() {
		clearTimeout(start);
		clearInterval(repeat);
		start = repeat = undefined;
		onHolding?.(false);
	}

	return {
		down() {
			stop();
			held = false;
			start = setTimeout(() => {
				held = true;
				onHolding?.(true);
				onHold();
				repeat = setInterval(onHold, repeatMs);
			}, holdMs);
		},
		up: stop,
		click() {
			if (held) {
				held = false; // the tap that ends a hold is not a tap
				return;
			}
			onTap();
		}
	};
}
