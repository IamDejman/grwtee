/** The garment on each service's panel, cut from cloth like a pattern: one shape for each piece. */

export type Cloth = "deep" | "regal" | "medium" | "lilac";

export type Piece = {
  d: string;
  cloth: Cloth;
  /** Turned over: the same piece on the other side of the middle. */
  flip?: true;
  /** Seams and top stitching, in the service's own line. */
  seams?: string;
  /** Where the piece lies before the garment comes together: across, down, and degrees. */
  from?: readonly [number, number, number];
};

/** Drawn on a 400 by 520 grid. */
export const GRID = { width: 400, height: 520 };

const both = (piece: Piece): Piece[] => [{ ...piece, flip: true }, piece];
const button = (x: number, y: number, cloth: Cloth = "lilac", r = 6): Piece => ({
  d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
  cloth
});

export type Garment = {
  /** Longer than its panel, so it runs off the bottom. */
  long?: true;
  pieces: readonly Piece[];
};

/** By slug, so a service keeps its garment when the list is reordered. One without a garment is all text. */
export const GARMENTS: Record<string, Garment> = {
  // Blazer
  "virtual-personal-styling": {
    pieces: [
      { d: "M166 50C186 62 214 62 234 50L226 150L208 286L176 150Z", cloth: "lilac", seams: "M170 72C188 82 212 82 230 72", from: [0, -14, 0] },
      ...both({ d: "M88 92C60 104 48 142 41 194C33 256 25 326 28 424L29 450C48 458 72 459 91 454L95 424C99 352 107 300 114 236L116 122Z", cloth: "medium", seams: "M31 430C50 437 74 438 93 433", from: [-26, 8, 5] }),
      ...both({ d: "M170 54L96 82C85 87 83 96 89 112C101 150 107 186 105 214C113 250 121 280 121 306C117 352 97 402 82 456C120 470 160 474 192 468C208 464 214 448 214 430L214 280Z", cloth: "regal", seams: "M143 226C150 254 153 278 152 304C150 324 146 338 142 350M140 380C137 412 134 442 132 468", from: [-14, 10, -2] }),
      { d: "M182 104L146 150L88 128C98 182 146 232 197 262C194 212 192 158 182 104Z", cloth: "deep", flip: true, seams: "M101 142C116 186 156 230 188 250", from: [10, -8, 4] },
      { d: "M182 104L146 150L88 128C98 182 150 240 214 288C206 226 196 164 182 104Z", cloth: "deep", seams: "M101 142C116 186 160 234 204 268", from: [-10, -8, -4] },
      ...both({ d: "M172 46L150 56C138 80 128 104 116 128L145 145L183 102Z", cloth: "deep", from: [-6, -14, -4] }),
      ...both({ d: "M98 358L160 350L163 374C142 381 118 383 96 381Z", cloth: "medium" }),
      { d: "M258 196L300 189L302 201L260 208Z", cloth: "medium" },
      button(199, 306),
      button(199, 350)
    ]
  },
  // Wide-leg trousers
  "virtual-wardrobe-styling": {
    long: true,
    pieces: [
      { d: "M120 74C104 122 96 162 92 212C82 322 60 440 40 566L192 566C196 462 199 342 200 242L201 86C172 86 142 82 120 74Z", cloth: "medium", flip: true, seams: "M150 100C138 224 128 400 116 560", from: [16, 14, 3] },
      { d: "M120 74C104 122 96 162 92 212C82 322 60 440 40 566L192 566C196 462 199 342 200 242L201 86C172 86 142 82 120 74Z", cloth: "regal", seams: "M150 100C138 224 128 400 116 560M184 92V172C184 194 191 204 200 208", from: [-16, 14, -3] },
      ...both({ d: "M119 74C130 79 142 81 154 83C146 116 128 140 100 156C105 126 111 99 119 74Z", cloth: "lilac", from: [-14, -6, -8] }),
      { d: "M126 34C160 46 240 46 274 34L280 68C240 82 160 82 120 68Z", cloth: "deep", seams: "M126 60C164 73 236 73 274 60", from: [0, -16, 0] },
      button(200, 58)
    ]
  },
  // Trench coat on its hanger
  "wardrobe-revamp": {
    long: true,
    pieces: [
      { d: "M196 66V46C196 40 200 37 205 34C210 31 213 27 213 22C213 14 207 8 199 8C191 8 185 13 184 21H191C192 17 195 15 199 15C203 15 206 18 206 22C206 25 204 27 201 29C194 33 189 38 189 46V66Z", cloth: "lilac" },
      { d: "M158 74C182 88 218 88 242 74L232 160H168Z", cloth: "lilac" },
      ...both({ d: "M92 104C64 114 52 150 44 198C36 250 30 304 28 358C46 368 70 370 90 364C96 310 106 262 114 218Z", cloth: "medium", from: [-26, 8, 5] }),
      ...both({ d: "M28 318L92 326L90 344L26 336Z", cloth: "deep", from: [-26, 8, 5] }),
      { d: "M126 292C112 380 94 470 80 570H222V292Z", cloth: "regal", flip: true, seams: "M104 552H210", from: [12, 14, 2] },
      { d: "M126 292C112 380 94 470 80 570H226V292Z", cloth: "regal", seams: "M212 300V560", from: [-12, 14, -2] },
      { d: "M170 70L94 100C100 142 116 180 119 214C122 236 125 250 126 266H214V120Z", cloth: "regal", flip: true, from: [14, -4, 2] },
      { d: "M170 70L94 100C100 142 116 180 119 214C122 236 125 250 126 266H214V120Z", cloth: "regal", from: [-14, -4, -2] },
      { d: "M160 86L97 108C101 146 112 184 126 204C150 208 176 200 196 184Z", cloth: "medium", seams: "M107 118C112 150 120 178 131 195C152 197 172 191 188 178", from: [-24, -8, -5] },
      { d: "M176 96L138 148L98 136C114 188 156 222 197 246C196 200 190 150 176 96Z", cloth: "deep", flip: true, seams: "M112 150C128 188 160 216 188 233", from: [10, -10, 4] },
      { d: "M176 96L138 148L98 136C114 188 160 228 212 256C206 200 194 150 176 96Z", cloth: "deep", seams: "M112 150C128 188 164 220 202 241", from: [-10, -10, -4] },
      ...both({ d: "M172 60L144 74C130 96 122 116 116 136L141 152L180 104Z", cloth: "deep", from: [-6, -16, -4] }),
      ...both({ d: "M112 332L134 325L142 392L120 398Z", cloth: "medium" }),
      { d: "M192 296H213L221 384L198 390Z", cloth: "deep", from: [6, 16, -8] },
      { d: "M124 266C170 274 230 274 276 266L278 292C230 300 170 300 122 292Z", cloth: "deep", seams: "M128 273C172 281 228 281 272 273M127 285C172 293 228 293 273 285" },
      { d: "M184 262H216V304H184ZM191 270V296H209V270Z", cloth: "lilac" },
      button(152, 240),
      button(248, 240),
      button(166, 336),
      button(234, 336),
      button(166, 392),
      button(234, 392)
    ]
  },
  // Evening gown
  "virtual-event-styling": {
    pieces: [
      ...both({ d: "M146 366C134 410 98 446 56 474C40 464 28 450 20 434C76 424 120 400 146 366Z", cloth: "lilac", seams: "M34 446C80 434 114 414 136 390", from: [-24, 10, -6] }),
      ...both({ d: "M160 84C148 88 138 98 130 110C138 140 151 164 153 194C151 224 139 250 137 276C137 310 145 340 147 366C138 414 104 460 62 484C86 498 112 504 140 506C155 466 169 416 172 366C171 340 165 310 166 274C167 254 175 230 176 194C175 156 166 118 160 84Z", cloth: "medium", seams: "M82 482C102 490 122 494 138 495", from: [-18, 6, 2] }),
      { d: "M200 100C192 86 180 80 165 82C170 118 180 156 181 194C180 230 172 254 171 274C170 310 176 340 177 366C174 416 160 466 145 507C180 516 220 516 255 507C240 466 226 416 223 366C224 340 230 310 229 274C228 254 220 230 219 194C220 156 230 118 235 82C220 80 208 86 200 100Z", cloth: "regal", seams: "M152 495C182 504 218 504 248 495", from: [0, 12, 0] },
      { d: "M102 96C130 68 172 64 206 92C202 110 196 124 186 134C160 116 138 120 118 142C108 130 102 114 102 96Z", cloth: "deep", flip: true, seams: "M114 100C138 80 170 78 194 98", from: [14, -14, 4] },
      { d: "M102 96C130 68 174 62 222 94C214 114 204 128 190 138C162 116 138 120 118 142C108 130 102 114 102 96Z", cloth: "deep", seams: "M114 100C138 80 172 76 206 98", from: [-14, -14, -4] }
    ]
  },
  // Party dress
  "photoshoot-styling": {
    pieces: [
      ...both({ d: "M156 240C126 286 76 342 30 382C42 398 56 408 72 416C106 364 142 298 156 240Z", cloth: "lilac", seams: "M44 382C54 392 64 399 76 405", from: [-20, 10, 7] }),
      ...both({ d: "M178 246L160 238C144 300 108 368 76 418C96 429 117 436 140 440C156 376 172 308 178 246Z", cloth: "regal", seams: "M84 409C102 418 121 424 142 428", from: [-10, 12, 3] }),
      { d: "M182 248L200 266L218 248C226 308 240 378 256 441C220 452 180 452 144 441C160 378 174 308 182 248Z", cloth: "medium", seams: "M149 430C182 440 218 440 251 430", from: [0, 16, 0] },
      ...both({ d: "M143 122C134 84 94 62 58 80C26 96 14 142 28 180C36 202 52 214 70 218C94 218 116 208 130 192C142 174 147 148 143 122Z", cloth: "medium", seams: "M86 208C62 188 52 148 64 108M104 203C88 176 84 136 94 94M121 191C114 164 114 130 120 102", from: [-22, -4, -6] }),
      ...both({ d: "M68 223C94 225 118 214 133 197L142 211C126 231 98 243 70 240Z", cloth: "deep", from: [-22, 6, -6] }),
      ...both({ d: "M164 108C154 112 146 118 140 127C144 162 153 200 159 233L177 240C172 194 166 146 164 108Z", cloth: "regal", from: [-10, -6, -3] }),
      { d: "M200 119C192 104 181 100 168 106C170 146 176 194 181 242L200 261L219 242C224 194 230 146 232 106C219 100 208 104 200 119Z", cloth: "deep", seams: "M200 132V246" }
    ]
  },
  // Sun hat and tiered sundress
  "virtual-vacation-styling": {
    long: true,
    pieces: [
      { d: "M66 462C120 480 280 480 334 462C350 498 362 536 370 580H30C38 536 50 498 66 462Z", cloth: "lilac", from: [0, 26, 0] },
      { d: "M104 362C142 376 258 376 296 362C312 394 324 426 334 458C280 476 120 476 66 458C76 426 88 394 104 362Z", cloth: "regal", seams: "M76 446C126 462 274 462 324 446", from: [0, 16, 0] },
      { d: "M137 276H263C274 304 286 332 296 358C258 372 142 372 104 358C114 332 126 304 137 276Z", cloth: "medium", seams: "M112 347C148 359 252 359 288 347", from: [0, 8, 0] },
      { d: "M164 126H177C182 156 189 180 200 200V252H140C137 216 146 182 171 164Z", cloth: "regal", flip: true, from: [12, -4, 3] },
      { d: "M164 126H177C185 172 204 216 238 252H140C137 216 146 182 171 164Z", cloth: "regal", seams: "M176 168C186 200 202 226 222 246", from: [-12, -4, -3] },
      { d: "M139 254H261L264 273H136Z", cloth: "deep" },
      { d: "M56 88C72 62 128 54 200 54C272 54 328 62 344 88C322 116 264 126 200 126C136 126 78 116 56 88Z", cloth: "medium", seams: "M74 89C100 108 146 114 200 114C254 114 300 108 326 89", from: [0, -10, -3] },
      { d: "M134 78C134 36 160 12 200 12C240 12 266 36 266 78C246 90 154 90 134 78Z", cloth: "regal", from: [0, -20, -3] },
      { d: "M133 62C156 76 244 76 267 62L267 80C246 93 154 93 133 80Z", cloth: "deep", from: [0, -16, -3] }
    ]
  },
  // Shirt
  "contract-styling": {
    pieces: [
      { d: "M166 50C186 62 214 62 234 50L228 100H172Z", cloth: "lilac" },
      ...both({ d: "M106 92C76 104 62 146 52 202C42 262 36 326 34 386C52 396 76 398 96 394C100 334 108 280 118 232L120 130Z", cloth: "medium", from: [-26, 8, 5] }),
      ...both({ d: "M33 391C52 401 76 403 96 399L94 438C72 444 50 442 31 434Z", cloth: "deep", seams: "M40 432C54 436 72 437 87 434", from: [-26, 14, 5] }),
      { d: "M164 66L110 92C114 142 124 192 124 242C122 322 116 396 108 458C134 492 172 496 206 480V96Z", cloth: "regal", flip: true, seams: "M120 456C142 480 172 484 198 472", from: [14, 8, 2] },
      { d: "M164 66L110 92C114 142 124 192 124 242C122 322 116 396 108 458C134 492 172 496 206 480V96Z", cloth: "regal", seams: "M120 456C142 480 172 484 184 478", from: [-14, 8, -2] },
      ...both({ d: "M164 64L107 91L110 124C134 132 162 130 188 118Z", cloth: "medium", seams: "M116 118C138 124 160 122 180 113", from: [-14, -8, -4] }),
      { d: "M188 100H212V486H188Z", cloth: "deep", from: [0, 10, 0] },
      ...both({ d: "M167 46L142 72L162 134L200 98C186 86 174 68 167 46Z", cloth: "deep", seams: "M150 78L166 121", from: [-8, -14, -5] }),
      { d: "M234 176H288V232L261 246L234 232Z", cloth: "medium", seams: "M240 188H282", from: [10, 4, 4] },
      button(200, 150),
      button(200, 210),
      button(200, 270),
      button(200, 330),
      button(200, 390)
    ]
  }
};
