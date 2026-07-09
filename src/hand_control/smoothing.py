"""Suavização exponencial (EMA) de uma posição 2D ao longo do tempo."""


class ExponentialSmoother:
    """Suaviza uma sequência de pontos (x, y) usando média móvel exponencial.

    Reduz o jitter do cursor sem introduzir a latência de uma média por janela fixa.
    """

    def __init__(self, alpha: float):
        if not 0.0 < alpha <= 1.0:
            raise ValueError("alpha deve estar no intervalo (0, 1]")
        self._alpha = alpha
        self._value = None

    def update(self, x: float, y: float) -> tuple[float, float]:
        if self._value is None:
            self._value = (x, y)
        else:
            prev_x, prev_y = self._value
            self._value = (
                self._alpha * x + (1 - self._alpha) * prev_x,
                self._alpha * y + (1 - self._alpha) * prev_y,
            )
        return self._value
