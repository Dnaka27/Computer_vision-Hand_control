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


class OneEuroFilter:
    """Filtro One Euro para um ponto 2D: firme parado, responsivo em movimento rápido.

    O corte de frequência sobe com a velocidade, então o tremor da cabeça parada é
    suprimido sem atrasar movimentos largos (Casiez et al., 2012).
    """

    def __init__(self, min_cutoff: float, beta: float, d_cutoff: float = 1.0):
        self._min_cutoff = min_cutoff
        self._beta = beta
        self._d_cutoff = d_cutoff
        self._prev_time = None
        self._prev_value = None
        self._prev_speed = (0.0, 0.0)

    @staticmethod
    def _alpha(cutoff: float, dt: float) -> float:
        tau = 1.0 / (2 * 3.141592653589793 * cutoff)
        return 1.0 / (1.0 + tau / dt)

    def reset(self):
        self._prev_time = None
        self._prev_value = None
        self._prev_speed = (0.0, 0.0)

    def update(self, x: float, y: float, timestamp: float) -> tuple[float, float]:
        if self._prev_time is None or timestamp <= self._prev_time:
            self._prev_time = timestamp
            self._prev_value = (x, y)
            return x, y

        dt = timestamp - self._prev_time
        a_d = self._alpha(self._d_cutoff, dt)
        raw_speed = ((x - self._prev_value[0]) / dt, (y - self._prev_value[1]) / dt)
        speed = tuple(a_d * r + (1 - a_d) * p for r, p in zip(raw_speed, self._prev_speed))

        magnitude = (speed[0] ** 2 + speed[1] ** 2) ** 0.5
        a = self._alpha(self._min_cutoff + self._beta * magnitude, dt)
        value = (a * x + (1 - a) * self._prev_value[0], a * y + (1 - a) * self._prev_value[1])

        self._prev_time = timestamp
        self._prev_value = value
        self._prev_speed = speed
        return value
