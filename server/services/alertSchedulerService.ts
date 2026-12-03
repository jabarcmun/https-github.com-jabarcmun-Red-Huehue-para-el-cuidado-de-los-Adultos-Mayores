export interface AlertCadenceRule {
  color: 'red' | 'yellow' | 'green' | 'blue' | 'gray';
  name: string;
  triggerSource: string;
  senderRoleId: number;
  targetRoleIds: number[];
  intervalMinutes: number[];
  cadenceLabel: string;
  description: string;
}

export const ALERT_CADENCE_RULES: AlertCadenceRule[] = [
  {
    color: 'red',
    name: 'Alerta Roja (Peligro)',
    triggerSource: 'Botón Rojo de Usuario 1 (Adulto Mayor)',
    senderRoleId: 1,
    targetRoleIds: [2, 3, 4, 5],
    intervalMinutes: [10],
    cadenceLabel: 'Cada 10 minutos',
    description:
      'Emergencia o peligro inmediato. Se repite cada 10 minutos hacia Familiar A (2), Familiar B (3), Vecinos (4) y Voluntarios (5) hasta su atención.',
  },
  {
    color: 'yellow',
    name: 'Alerta Amarilla (Atención)',
    triggerSource: 'Botón Amarillo de Usuario 1 (Adulto Mayor)',
    senderRoleId: 1,
    targetRoleIds: [2, 3, 4],
    intervalMinutes: [180],
    cadenceLabel: 'Cada 3 horas',
    description:
      'Solicitud de apoyo, compañía o revisión médica no urgente. Se repite cada 3 horas hacia Familiar A (2), Familiar B (3) y Vecinos (4).',
  },
  {
    color: 'green',
    name: 'Alerta Verde (Videollamada y Comunicación)',
    triggerSource: 'Programador Automático Red Huehuetéotl',
    senderRoleId: 1,
    targetRoleIds: [2, 3],
    intervalMinutes: [480, 720, 1440],
    cadenceLabel: 'Cada 8h, 12h y 24h',
    description:
      'Invita automáticamente a Familiar A (2) y Familiar B (3) cada 8, 12 y 24 horas a realizar una videollamada o comunicarse con el Adulto Mayor.',
  },
  {
    color: 'blue',
    name: 'Alerta Azul (Eventos Culturales y Artísticos)',
    triggerSource: 'Cartelera Zonal Red Huehuetéotl',
    senderRoleId: 5,
    targetRoleIds: [1],
    intervalMinutes: [1440],
    cadenceLabel: 'Cartelera local diaria',
    description:
      'Informa directamente al Adulto Mayor (Usuario 1) sobre eventos culturales, talleres y actividades artísticas accesibles en su zona.',
  },
  {
    color: 'gray',
    name: 'Alerta Gris (Recordatorio de Visita)',
    triggerSource: 'Programador Semanal Red Huehuetéotl',
    senderRoleId: 1,
    targetRoleIds: [2, 3],
    intervalMinutes: [10080],
    cadenceLabel: 'Cada 7 días',
    description:
      'Recordatorio semanal cada 7 días dirigido a Familiar A (2) y Familiar B (3) para visitar presencialmente al Adulto Mayor.',
  },
];

export function evaluateAlertSchedules(lastContactHours = 8, daysSinceVisit = 7) {
  return ALERT_CADENCE_RULES.map((rule) => {
    let nextDueMinutes = rule.intervalMinutes[0];
    let dueNow = false;
    if (rule.color === 'green') {
      const hours = lastContactHours;
      if (hours >= 24) {
        nextDueMinutes = 1440;
        dueNow = true;
      } else if (hours >= 12) {
        nextDueMinutes = 720;
        dueNow = true;
      } else if (hours >= 8) {
        nextDueMinutes = 480;
        dueNow = true;
      } else {
        nextDueMinutes = Math.max(1, (8 - hours) * 60);
      }
    } else if (rule.color === 'gray') {
      dueNow = daysSinceVisit >= 7;
      nextDueMinutes = dueNow ? 0 : (7 - daysSinceVisit) * 1440;
    }

    return {
      ...rule,
      dueNow,
      nextDueMinutes,
    };
  });
}
