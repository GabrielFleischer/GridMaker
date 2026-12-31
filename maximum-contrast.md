# Maximum contrast with HSL constraints

Given a background color $C$, choose a foreground color $X$ that maximizes the RGB and luma score below. Use HSL to restrict the available foreground colors. The caller supplies any finite $\sigma\ge 0$.

| Mode | What can vary | Full ranges | With optional bounds |
|---|---|---:|---:|
| Fixed hue | Saturation and lightness | 3 candidates | Up to 6 |
| Grayscale | Lightness only | 2 endpoints | Up to 2 |
| Dynamic | Hue, saturation and lightness | 8 candidates | Up to 36 |

**To keep a fixed hue visible**, choose $S_{min}>0$ and $0<L_{min}\le L_{max}<1$. Otherwise black, white or gray may win. For example, an orange foreground can use $H=30^\circ$, $S\in[0.6,1]$ and $L\in[0.2,0.8]$.

## Inputs and output

- Use gamma-encoded sRGB channels $C=(r,g,b)\in[0,1]^3$. Divide 8-bit values by 255.
- Supply a finite hue in degrees for fixed hue mode. Wrap it modulo 360. Other modes ignore the hue argument.
- Saturation and lightness each default to the closed interval $[0,1]$. Equal endpoints fix a component. Grayscale overrides saturation with zero.
- HSL lightness $L$ controls the available colors. Luma $Y$ contributes to their score. For a gray color, $Y=L$.
- Return normalized RGB. Round to 8-bit only after selection. Quantization may slightly change the resulting hue or bounds.
- On equal computed scores, keep the first candidate in the reference order.

## Distance

Use the BT.601 luma coefficients as a brightness approximation on the encoded channels.

$$
w=(0.299,0.587,0.114)^T,\qquad Y(C)=w^TC.
$$

Define $\Delta=C-C'$. The squared distance is

$$
S_\sigma(C,C')=D_\sigma(C,C')^2
=\|\Delta\|_2^2+\sigma(w^T\Delta)^2.
$$

Equivalently,

$$
S_\sigma=\Delta r^2+\Delta g^2+\Delta b^2
+\sigma(0.299\Delta r+0.587\Delta g+0.114\Delta b)^2.
$$

The first term measures ordinary RGB distance, which already includes some brightness variation. The second gives extra weight to changes in luma. Squaring the weighted sum introduces cross terms between channels, so changing $\sigma$ can change the winning color.

Geometrically, $D_\sigma$ is Euclidean distance after mapping each color to $(r,g,b,\sqrt{\sigma}Y(C))$. Since the square root is increasing, ranking candidates by $S_\sigma$ gives the same result as ranking by $D_\sigma$.

## Three search modes

For a fixed background, the score is strictly convex in the foreground RGB vector. On any line segment its maximum occurs at an endpoint. The same argument applies to the vertices of a triangle or cube.

### Fixed hue

Let $B=(0,0,0)$, $W=(1,1,1)$ and $P=\operatorname{RGB}(h,1,1/2)$ be black, white and the fully saturated color at the chosen hue. Set $q=S\min(L,1-L)$. The standard [HSL to sRGB conversion](https://www.w3.org/TR/css-color-4/#hsl-to-rgb) can be written as

$$
X=(1-L-q)B+(L-q)W+2qP.
$$

All three coefficients are nonnegative and sum to one. Consequently, the score cannot exceed the best score among $B,W,P$. All three are attainable with full ranges, so testing them suffices. At $L=0$ or $L=1$ the selected hue has no visible effect.

### Grayscale

Force $S=0$ and ignore hue. Every candidate is $X=(t,t,t)$ with $t\in[u,v]$, the allowed lightness interval. Define $T=r+g+b+\sigma Y(C)$. Expanding the score gives

$$
S_\sigma(C,X)=\|C\|^2+\sigma Y(C)^2-2tT+(3+\sigma)t^2.
$$

Subtract the score at $u$ from the score at $v$. The difference is $(v-u)((3+\sigma)(u+v)-2T)$. Choose $v$ if $2T<(3+\sigma)(u+v)$ and $u$ otherwise. With full bounds the result is white or black. The code evaluates both endpoints directly to reuse the same scoring function.

### Dynamic with full ranges

Fix $C$ and write $F(X)=S_\sigma(C,X)$. Then

$$
F(X)=(C-X)^T A(C-X),\qquad A=I+\sigma ww^T.
$$

For every nonzero vector $v$,

$$
v^T A v=\|v\|_2^2+\sigma(w^Tv)^2>0.
$$

The Hessian $2A$ is positive definite, so $F$ is strictly convex. Every point $X$ in the RGB cube is a convex combination of its vertices $V_i$. Write $X=\sum_i\alpha_iV_i$, with $\alpha_i\ge0$ and $\sum_i\alpha_i=1$. By convexity,

$$
F(X)\le\sum_i\alpha_i F(V_i)\le\max_i F(V_i).
$$

For a non-vertex point, at least two distinct vertices have positive weights, making the first inequality strict. Hence every maximizer is a vertex.

$$
\underset{X\in[0,1]^3}{\arg\max}\ F(X)
=\underset{X\in\{0,1\}^3}{\arg\max}\ F(X).
$$

The result also holds for 8-bit RGB because its grid includes all eight vertices.

| Candidate | RGB | Luma |
|---|---|---:|
| Black | (0, 0, 0) | 0.000 |
| White | (1, 1, 1) | 1.000 |
| Red | (1, 0, 0) | 0.299 |
| Green | (0, 1, 0) | 0.587 |
| Blue | (0, 0, 1) | 0.114 |
| Yellow | (1, 1, 0) | 0.886 |
| Cyan | (0, 1, 1) | 0.701 |
| Magenta | (1, 0, 1) | 0.413 |

## Optional bounds for fixed hue and dynamic modes

Build the following candidate sets, dropping duplicates.

- Hue: use the requested hue for fixed hue mode. For dynamic mode use $0°,60°,120°,180°,240°,300°$.
- Saturation: use both ends of the allowed interval.
- Lightness: use both ends of the allowed interval and include $0.5$ if it lies inside.

Evaluate every combination. For fixed hue this takes at most $1\times2\times3=6$ evaluations. For dynamic hue the limit is $6\times2\times3=36$.

**Why this works.** In the HSL formula above, $P$ is linear between successive hue sector boundaries, including the wrap from 300° to 360°. The factor $\min(L,1-L)$ changes slope at $L=0.5$. Within each resulting region, varying just one HSL coordinate traces a straight RGB segment while the others stay fixed. Move each coordinate in turn to its better endpoint. No step decreases the score, so at least one candidate in the finite set attains the global maximum.

## How the weight changes the result

For each candidate, define $A_i=\|C-V_i\|_2^2$ and $B_i=(Y(C)-Y(V_i))^2$. Its score is a line in $\sigma$.

$$
S_i(\sigma)=A_i+\sigma B_i.
$$

In unrestricted dynamic mode at zero weight, each channel independently chooses its farthest endpoint. At large weights the candidate with the greatest luma difference wins, with RGB distance breaking equal slopes. Two lines with different slopes cross at

$$
\sigma_{ij}=\frac{A_j-A_i}{B_i-B_j}.
$$

A crossing can change the winner only if it occurs at a nonnegative weight and both candidates attain the maximum there.

For example, for pure red, cyan scores $3+0.402^2\sigma$ and white scores $2+0.701^2\sigma$. They tie at $\sigma=1/(0.701^2-0.402^2)$. Cyan wins below this threshold and white above it. The implementation can compare all eight scores directly without computing thresholds.

## Reference implementation

```python
from colorsys import hls_to_rgb
from itertools import product
from math import isfinite

BLACK, WHITE = (0, 0, 0), (1, 1, 1)
CUBE = (BLACK, WHITE, (1, 0, 0), (0, 1, 0), (0, 0, 1),
        (1, 1, 0), (0, 1, 1), (1, 0, 1))

def maximum_contrast(r, g, b, sigma, *, mode="dynamic", hue=None,
                     saturation=(0, 1), lightness=(0, 1)):
    if not all(0 <= x <= 1 for x in (r, g, b)):
        raise ValueError("Expected normalized sRGB channels")
    if not isfinite(sigma) or sigma < 0:
        raise ValueError("Expected a finite nonnegative weight")
    if mode not in ("fixed_hue", "grayscale", "dynamic"):
        raise ValueError("Unknown mode")

    lo, hi = lightness
    s0, s1 = (0, 0) if mode == "grayscale" else saturation
    if not (0 <= lo <= hi <= 1 and 0 <= s0 <= s1 <= 1):
        raise ValueError("Invalid HSL bounds")
    if mode == "fixed_hue":
        if hue is None or not isfinite(hue):
            raise ValueError("A finite hue in degrees is required")
        hue = hue % 360

    full = (s0, s1, lo, hi) == (0, 1, 0, 1)
    if mode == "grayscale":
        candidates = ((lo,)*3, (hi,)*3)
    elif full and mode == "dynamic":
        candidates = CUBE
    elif full:
        candidates = (BLACK, WHITE, hls_to_rgb(hue / 360, 0.5, 1))
    else:
        hues = (hue,) if mode == "fixed_hue" else range(0, 360, 60)
        levels = sorted({lo, hi, min(hi, max(lo, 0.5))})
        # Python colorsys takes hue in turns, then lightness, then saturation.
        candidates = (hls_to_rgb(h / 360, level, s)
                      for h, s, level in product(hues, sorted({s0, s1}), levels))

    def score(candidate):
        dr, dg, db = (x-y for x, y in zip((r, g, b), candidate))
        dy = (299*dr + 587*dg + 114*db) / 1000
        return dr*dr + dg*dg + db*db + sigma*(dy*dy)

    return max(candidates, key=score)
```

The original four-argument call still selects dynamic mode. Every mode takes constant time and space. Floating-point rounding can affect near ties.

## Examples and verification

The following checks accept the weight as an argument.

```python
def verify(sigma):
    assert maximum_contrast(*BLACK, sigma) == WHITE
    assert maximum_contrast(*WHITE, sigma, mode="grayscale") == BLACK
    gray = maximum_contrast(*BLACK, sigma, mode="grayscale",
                            hue=120, lightness=(0.2, 0.8))
    assert gray == (0.8, 0.8, 0.8)
    orange = maximum_contrast(*BLACK, sigma, mode="fixed_hue",
                              hue=30, saturation=(0.6, 1),
                              lightness=(0.2, 0.8))
    assert all(abs(x-y) < 1e-12 for x, y in zip(orange, (1, 0.8, 0.6)))
    assert maximum_contrast(*BLACK, sigma, mode="fixed_hue", hue=30) == WHITE
```

Also test zero-weight ties, both sides of the red transition above, wrapped hues, equal bounds and invalid inputs.

## Optional normalized distance

The RGB squared distance is at most 3 and the squared luma difference is at most 1. Black and white attain both bounds simultaneously. For a score in $[0,1]$, use

$$
\widehat D_\sigma(C,C')=\sqrt{\frac{S_\sigma(C,C')}{3+\sigma}}.
$$

Normalization preserves the ranking for any given weight.

## Scope

The candidate search in each mode is exact for this metric. The metric is a heuristic for human vision. Its luma estimate differs from linear relative luminance, and the score does not establish text accessibility or perceptual uniformity.
