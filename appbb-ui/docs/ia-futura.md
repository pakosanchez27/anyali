# IA futura para Anyalí

## Propósito

Incorporar IA como apoyo para organizar, consultar y resumir información familiar. La IA no debe diagnosticar, indicar tratamientos, calcular dosis ni sustituir la valoración de un profesional de salud.

## Alcance inicial recomendado

### 1. Resumen del día

Mostrar en Inicio un texto breve construido a partir de registros existentes, por ejemplo: “Hoy Emma tuvo 4 tomas, 2 cambios de pañal y una siesta de 1 h 15 min”.

- Usar datos ya registrados.
- Distinguir datos ausentes de valores cero.
- No formular recomendaciones médicas.

### 2. Resumen para pediatría

Añadir en Resumen > Reportes una acción “Crear resumen para consulta”.

- Elegir niño y período.
- Consolidar alimentación, sueño, pañales, crecimiento, síntomas, vacunas y medicación registrada.
- Generar un borrador editable antes de exportar o compartir.
- Limitarse a hechos registrados; no inferir diagnósticos.

### 3. Registro asistido por texto

Ofrecer una acción opcional “Ayúdame a registrar” desde Registrar.

Ejemplos de entrada:

- “Emma tomó 120 ml a las 8.”
- “Durmió desde las 2 hasta las 3:15.”
- “Pañal mojado hace 10 minutos.”

La IA extrae campos y muestra un formulario para revisión. Nunca guarda un registro sin confirmación explícita de la persona cuidadora.

## Fases posteriores

1. Búsqueda en lenguaje natural sobre el historial: “¿Cuándo fue el último biberón?”.
2. Sugerencias opcionales de recordatorios basadas en patrones observados.
3. Asistente de ayuda sobre el uso de Anyalí, sin acceso al historial infantil.

## Límites de seguridad

- No diagnosticar síntomas ni enfermedades.
- No recomendar, modificar ni calcular dosis de medicamentos.
- No clasificar hitos del desarrollo como retrasos.
- No presentar predicciones de sueño, alimentación o salud como certezas.
- No enviar datos infantiles a servicios externos sin consentimiento claro y específico.

## Arquitectura propuesta

### Procesamiento local

Resolver localmente, con Dexie y lógica de aplicación:

- Filtros del historial.
- Cálculos, conteos y resúmenes numéricos.
- Detección sencilla de patrones.
- Preparación estructurada de reportes.

### Procesamiento remoto con consentimiento

Usar Laravel como intermediario para redacción narrativa, extracción desde texto libre o ayuda contextual:

1. La persona inicia la acción y ve qué información se enviará.
2. El frontend envía solo los datos mínimos necesarios a Laravel.
3. Laravel llama al proveedor de IA; ninguna clave queda expuesta en React.
4. La respuesta llega como borrador editable.
5. No conservar prompts ni datos externos salvo autorización explícita.

## Criterios de aceptación para el MVP

- Cada respuesta indica que es un resumen de registros, no consejo médico.
- El usuario puede editar, cancelar o confirmar cualquier borrador.
- El sistema funciona con datos sincronizados y locales cuando la función no requiera un modelo remoto.
- Las acciones remotas requieren conexión y consentimiento informado.
- Se registran errores técnicos sin incluir datos sensibles del menor.

## Prioridad

Implementar primero: resumen del día, resumen para pediatría y registro asistido con confirmación.
