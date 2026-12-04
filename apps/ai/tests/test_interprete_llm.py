"""Fase 3 del plan del chatbot: la IA interpreta la consulta y elige la ficha; el texto visible sale de la ficha.

Sin red: Azure OpenAI se simula con `httpx.MockTransport`. La redacción generativa se simula caída (500) para aislar
el intérprete: así cualquier cambio en la respuesta proviene solo de la ficha que eligió la IA.
"""

from __future__ import annotations

import json

import httpx
from pydantic import SecretStr

from app.services.chat_engine import AdvisorEngine
from app.services.gemini import INTERPRETER_PROMPT, GeminiSelector
from app.services.llm_backends import AzureOpenAIBackend
from tests.test_phase_c import make_engine
from tests.test_ronda2_jurado import CATALOGO_RONDA2

QUEJA = "Tienen libro de reclamaciones virtual para registrar una queja formal"


def _respuesta(resultado: dict[str, object]) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {
        "role": "assistant", "content": json.dumps(resultado)}}]})


class _Azure:
    """Simula Azure: responde al intérprete con `interpretacion` y falla la redacción (500)."""

    def __init__(self, interpretacion: dict[str, object] | None) -> None:
        self.interpretacion = interpretacion
        self.consultas: list[dict[str, object]] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        sistema = body["messages"][0]["content"]
        if not sistema.startswith(INTERPRETER_PROMPT):
            return httpx.Response(500)
        entrada = json.loads(body["messages"][1]["content"])
        entrada["fichas"] = json.loads(sistema[sistema.index("FICHAS OFICIALES"):].split("\n", 1)[1])
        entrada["_sistema"] = sistema
        self.consultas.append(entrada)
        if self.interpretacion is None:
            return httpx.Response(429)
        return _respuesta(self.interpretacion)


def _motor(azure: _Azure, *, interprete: bool = True) -> AdvisorEngine:
    selector = GeminiSelector(
        None,
        "horus-chat",
        httpx.MockTransport(azure),
        backend=AzureOpenAIBackend("https://horus-prueba.openai.azure.com", SecretStr("k" * 40), "2025-01-01-preview"),
        grounded=True,
        interpreter_enabled=interprete,
        cooldown_seconds=0,
    )
    return AdvisorEngine(make_engine(CATALOGO_RONDA2).kb, gemini=selector)


def _local(mensaje: str) -> set[str]:
    return {s.id for s in AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(mensaje).sources}


def test_si_la_ia_elige_otra_ficha_responde_con_el_texto_verificado_de_esa_ficha() -> None:
    assert "libro_reclamaciones" not in _local(QUEJA), "premisa: el motor local se equivoca con esta consulta"
    azure = _Azure({"fuente": "libro_reclamaciones", "fuera_de_alcance": False})
    motor = _motor(azure)
    reply = motor.chat(QUEJA)

    assert [s.id for s in reply.sources] == ["libro_reclamaciones"]
    ficha = motor.kb.get("libro_reclamaciones")
    assert ficha is not None
    assert reply.answer.startswith(ficha.answer[:40]), "el texto visible es el de la ficha, no de la IA"
    assert reply.generator is None, "no es redacción generativa: Laravel lo valida como respuesta local"
    assert reply.interpreted == "cambio", "marca para que Laravel lo registre como motor «interprete»"
    assert reply.model_dump()["interpreted"] == "cambio"
    assert reply.state is not None and reply.state.focus_ids == ["libro_reclamaciones"]
    assert len(azure.consultas) == 1


def test_lo_que_recibe_la_ia_son_fichas_compactas_y_la_consulta_como_dato() -> None:
    azure = _Azure({"fuente": "", "fuera_de_alcance": False})
    _motor(azure).chat(QUEJA)
    enviado = azure.consultas[0]
    assert enviado["consulta"] == QUEJA
    fichas = enviado["fichas"]
    assert isinstance(fichas, list) and fichas
    for ficha in fichas:
        assert set(ficha) <= {"id", "titulo", "tema", "resumen", "responde_a", "estado"}
        assert len(ficha["resumen"]) <= 220
        assert len(ficha["responde_a"]) <= 200
    matricula = next(f for f in fichas if f["id"] == "proceso_matricula_pasos")
    assert "grupo" in matricula["resumen"] or "grupo" in matricula["responde_a"], "llega lo que la ficha cubre"
    assert any(f.get("estado") == "no_publicado" for f in fichas), "también se ofrecen los datos no publicados"
    # Caché de Azure: lo fijo (instrucciones y fichas) va en el sistema; la consulta, al final del mensaje del usuario.
    assert QUEJA not in enviado["_sistema"]
    assert list(k for k in enviado if not k.startswith("_") and k != "fichas")[-1] == "consulta"


def test_si_coincide_con_el_motor_se_queda_la_respuesta_local() -> None:
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(QUEJA)
    elegida = local.sources[0].id
    reply = _motor(_Azure({"fuente": elegida, "fuera_de_alcance": False})).chat(QUEJA)
    assert reply.answer == local.answer
    assert reply.interpreted is None
    assert "interpreted" not in reply.model_dump(), "sin cambio, la respuesta local no cambia de forma"


def test_una_ficha_no_publicada_no_sustituye_una_respuesta_con_fuentes() -> None:
    """Medido 03/12/2026: «quiero separar mi vacante» perdía los pasos de la matrícula por «ese dato no se publica»."""
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(QUEJA)
    assert local.sources, "premisa: el motor responde con una ficha"
    motor = _motor(_Azure({"fuente": "", "fuera_de_alcance": False}))
    no_publicada = next(r for r in motor.kb.records if r.status == "unavailable")
    reply = _motor(_Azure({"fuente": no_publicada.id, "fuera_de_alcance": False})).chat(QUEJA)
    assert reply.answer == local.answer


def test_un_saludo_con_coma_no_se_redacta() -> None:
    """«Hola, ¿qué tal? Quería hacer unas consultas» se partía en dos preguntas y acababa redactado."""
    azure = _Azure({"fuente": "", "fuera_de_alcance": False})
    reply = _motor(azure).chat("Hola, ¿qué tal? Quería hacer unas consultas")
    assert reply.intent == "greeting"
    assert reply.generator is None


def test_fuera_de_alcance_responde_con_el_aviso_local_sin_inventar() -> None:
    reply = _motor(_Azure({"fuente": "", "fuera_de_alcance": True})).chat(QUEJA)
    assert reply.interpreted == "fuera_de_alcance"
    assert reply.intent == "out_of_scope"
    assert reply.abstained
    assert reply.sources == []


def test_sin_ficha_y_dentro_del_alcance_se_queda_la_respuesta_local() -> None:
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(QUEJA)
    reply = _motor(_Azure({"fuente": "", "fuera_de_alcance": False})).chat(QUEJA)
    assert reply.answer == local.answer


def test_si_azure_falla_queda_la_respuesta_local() -> None:
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(QUEJA)
    reply = _motor(_Azure(None)).chat(QUEJA)
    assert reply.answer == local.answer


def test_una_ficha_inexistente_se_descarta() -> None:
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(QUEJA)
    reply = _motor(_Azure({"fuente": "ficha_inventada", "fuera_de_alcance": False})).chat(QUEJA)
    assert reply.answer == local.answer


def test_desactivado_no_consulta_a_la_ia() -> None:
    azure = _Azure({"fuente": "libro_reclamaciones", "fuera_de_alcance": False})
    _motor(azure, interprete=False).chat(QUEJA)
    assert azure.consultas == []


def test_saludos_y_horario_en_vivo_no_pasan_por_el_interprete() -> None:
    azure = _Azure({"fuente": "libro_reclamaciones", "fuera_de_alcance": False})
    motor = _motor(azure)
    for mensaje in ("hola", "gracias", "ok", "¿están abiertos ahora?"):
        motor.chat(mensaje)
    assert azure.consultas == []


def test_la_misma_consulta_usa_la_cache_del_interprete() -> None:
    azure = _Azure({"fuente": "libro_reclamaciones", "fuera_de_alcance": False})
    motor = _motor(azure)
    motor.chat(QUEJA)
    motor.chat(QUEJA)
    assert len(azure.consultas) == 1
    assert motor.gemini is not None and motor.gemini.metrics_snapshot()["interpret_cache_hits"] == 1


def test_un_seguimiento_del_curso_en_foco_no_pasa_por_el_interprete() -> None:
    azure = _Azure({"fuente": "cursos_modalidades", "fuera_de_alcance": False})
    motor = _motor(azure)
    primero = motor.chat("Cuéntame del curso de Comunicación")
    consultas = len(azure.consultas)
    reply = motor.chat("¿es virtual?", state=primero.state)
    assert reply.intent == "followup_attribute"
    assert len(azure.consultas) == consultas


def test_si_el_motor_la_juzga_ajena_y_la_ia_no_ve_ficha_no_se_redacta() -> None:
    mensaje = "¿Dan soporte técnico a empresas?"
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(mensaje)
    assert local.intent == "out_of_scope", "premisa"
    azure = _Azure({"fuente": "", "fuera_de_alcance": False})
    reply = _motor(azure).chat(mensaje)
    assert reply.intent == "out_of_scope", "sin ficha clara no se redacta lo que el motor juzgó ajeno"
    assert len(azure.consultas) == 1


def test_no_encontre_curso_se_corrige_solo_con_un_curso_publicado() -> None:
    mensaje = "quiero estudiar algo de computación"
    local = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb).chat(mensaje)
    if "un curso o capacitación sobre ese tema" not in local.answer:
        return  # el catálogo de esta prueba ya lo resuelve sin IA
    curso = AdvisorEngine(make_engine(CATALOGO_RONDA2).kb)._published_courses()[0]
    reply = _motor(_Azure({"fuente": curso.id, "fuera_de_alcance": False})).chat(mensaje)
    assert [s.id for s in reply.sources] == [curso.id]
    # Una ficha que no es un curso no sustituye la abstención.
    reply = _motor(_Azure({"fuente": "contacto_canales", "fuera_de_alcance": False})).chat(mensaje)
    assert reply.answer == local.answer


def test_la_redaccion_respeta_el_presupuesto_que_le_queda() -> None:
    """Intérprete y redacción seguidos comparten el presupuesto de IA: la redacción no espera más de lo que queda."""
    import time as _time

    def lento(_request: httpx.Request) -> httpx.Response:
        _time.sleep(1.5)
        return httpx.Response(500)

    selector = GeminiSelector(
        None, "horus-chat", httpx.MockTransport(lento),
        backend=AzureOpenAIBackend("https://horus-prueba.openai.azure.com", SecretStr("k" * 40), "2025-01-01-preview"),
        grounded=True, cooldown_seconds=0, cache_ttl_seconds=0, total_timeout_seconds=3.8,
    )
    registros = [r for r in make_engine(CATALOGO_RONDA2).kb.records if r.status == "verified"][:5]
    inicio = _time.monotonic()
    assert selector.respond("¿Qué cursos tienen?", registros, office_status="abierto", budget_seconds=0.4) is None
    assert _time.monotonic() - inicio < 1.2, "cortó con el presupuesto (0,4 s), no con el plazo propio (3,8 s)"
    selector.close()
