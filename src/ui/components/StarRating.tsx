import React from "react";

interface StarRatingProps {
	rating: number | null | undefined;
	size?: "xs" | "sm" | "md";
	showEmptyTrack?: boolean;
	showNumber?: boolean;
	className?: string;
}

const STAR_FULL_PATH =
	"M12 2.1l2.95 5.98 6.6.96-4.78 4.66 1.13 6.58L12 17.17l-5.9 3.11 1.13-6.58L2.45 9.04l6.6-.96L12 2.1z";
const STAR_HALF_PATH =
	"M12 2.1l-2.95 5.98-6.6.96 4.78 4.66-1.13 6.58L12 17.17V2.1z";

const PIXEL_SIZE: Record<NonNullable<StarRatingProps["size"]>, number> = {
	xs: 11,
	sm: 13,
	md: 16,
};

export const StarRating: React.FC<StarRatingProps> = ({
	rating,
	size = "sm",
	showEmptyTrack = false,
	showNumber = false,
	className = "",
}) => {
	if (rating === null || rating === undefined || rating <= 0) {
		if (!showEmptyTrack) return null;
	}

	const clamped = Math.max(0, Math.min(5, Math.round((rating ?? 0) * 2) / 2));
	const fullCount = Math.floor(clamped);
	const hasHalf = clamped - fullCount >= 0.5;
	const px = PIXEL_SIZE[size];
	const totalSlots = showEmptyTrack ? 5 : fullCount + (hasHalf ? 1 : 0);

	if (totalSlots === 0) return null;

	return (
		<span
			className={`ivh-stars ivh-stars-${size} ${className}`.trim()}
			title={`${clamped} / 5`}
			aria-label={`${clamped} / 5`}
		>
			{Array.from({ length: totalSlots }, (_, idx) => {
				const isFull = idx < fullCount;
				const isHalf = !isFull && idx === fullCount && hasHalf;

				return (
					<svg
						key={idx}
						width={px}
						height={px}
						viewBox="0 0 24 24"
						className={`ivh-star-svg ${isFull ? "is-full" : isHalf ? "is-half" : "is-empty"}`}
						aria-hidden="true"
					>
						{showEmptyTrack || isHalf ? (
							<path
								d={STAR_FULL_PATH}
								className="ivh-star-bg"
							/>
						) : null}
						{isFull ? (
							<path d={STAR_FULL_PATH} className="ivh-star-fg" />
						) : isHalf ? (
							<path d={STAR_HALF_PATH} className="ivh-star-fg" />
						) : null}
					</svg>
				);
			})}
			{showNumber ? <span className="ivh-stars-num">{clamped}</span> : null}
		</span>
	);
};
