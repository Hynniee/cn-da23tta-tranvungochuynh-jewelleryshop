import { useId } from "react";

export default function MiraChibi({ waving }: { waving: boolean }) {
  const id = useId();
  // The outline follows the palm down to the cuff in the 1254px artwork.
  const palm = "M309 656 Q328 646 343 657 L370 691 Q389 664 402 683 L403 716 Q414 735 401 760 L405 768 Q395 791 367 806 L351 789 L310 780 L245 752 L247 678 Z";
  return (
    <svg className="mira-chibi" data-waving={waving} viewBox="0 0 1254 1254" aria-hidden="true">
      <defs>
        <image id={id} href="/mira-chibi.png" width="1254" height="1254" />
        <clipPath id={id + "-palm"}>
          <path d={palm} />
        </clipPath>
        <clipPath id={id + "-body"}>
          <path clipRule="evenodd" d={"M0 0H1254V1254H0Z " + palm} />
        </clipPath>
      </defs>
      {waving ? (
        <>
          <path fill="#42231a" d="M351 632L404 651L424 765L366 815L305 805L342 757Z" />
          <use href={"#" + id} clipPath={"url(#" + id + "-body)"} />
          <g className="mira-chibi-hand">
            <use href={"#" + id} clipPath={"url(#" + id + "-palm)"} />
          </g>
        </>
      ) : (
        <use href={"#" + id} />
      )}
    </svg>
  );
}
