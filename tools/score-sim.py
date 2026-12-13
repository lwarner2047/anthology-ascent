"""How much do early Field scores swing, and what fixes it? (See RESEARCH.md, section 2.1.)

Each session's raw measure = 100 × (1 + e), e ~ Normal(0, true spread). A new session is scored
against the earlier ones. Ideal scoring gives scores with SD 15, and about 4.6% beyond 100 ± 30.

Methods:
  now      median and MAD × 1.4826 with a 3% floor, as js/fieldscore.js does
  prior    the MAD blended with a typical spread (prior_cv) worth k sessions
  widened  prior, then widened by the uncertainty of the median: × sqrt(1 + 1.57 / n)
"""
import random
import statistics as st

random.seed(1)
TRIALS = 40000


def mad_sd(xs):
    m = st.median(xs)
    return st.median([abs(x - m) for x in xs]) * 1.4826


def score(new, base, method, prior_cv=0.04, k=4, floor=0.03):
    n, m = len(base), st.median(base)
    s = mad_sd(base)
    if method != 'now':
        s = ((k * (prior_cv * m) ** 2 + (n - 1) * s ** 2) / (k + n - 1)) ** 0.5
    s = max(s, floor * m)
    if method == 'widened':
        s *= (1 + 1.57 / n) ** 0.5
    return max(55, min(145, 100 + 15 * (new - m) / s))


def run(n, true_cv, method, **kw):
    fs = []
    for _ in range(TRIALS):
        xs = [100 * (1 + random.gauss(0, true_cv)) for _ in range(n + 1)]
        fs.append(score(xs[-1], xs[:-1], method, **kw))
    wild = sum(abs(f - 100) > 30 for f in fs) / len(fs)
    return f'SD {st.pstdev(fs):4.1f}, {wild * 100:4.1f}% beyond ±30'


if __name__ == '__main__':
    for true_cv in (0.02, 0.04, 0.08):
        print(f'\nTrue session-to-session spread {true_cv * 100:.0f}% (typical spread assumed: 4%)')
        for n in (3, 5, 8, 15):
            print(f'  {n:2d} earlier sessions | now {run(n, true_cv, "now")} | prior {run(n, true_cv, "prior")}'
                  f' | widened {run(n, true_cv, "widened")} | widened, right prior {run(n, true_cv, "widened", prior_cv=true_cv)}')
