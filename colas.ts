// Caso de estudio = fila para entrar al baño 
//hay 2 baños, prioridad (urgencias, niños y normal), donde si esperas mucho, subes a urgencia y registro del orden

type Priority = "URGENT" | "NORMAL";

interface Person {
  id: string;
  name: string;
  reason: "KID" | "MEDICAL" | "NORMAL";
  priority: Priority;
  minutes: number;   // tiempo estimado en el baño
  queuedAt: number;  // para aging
}

interface Stall {
  id: "S1" | "S2";
  busyUntil: number;
}

interface EntryLog {
  personId: string;
  name: string;
  stallId: Stall["id"];
  enteredAt: number;
  priority: Priority;
  reason: Person["reason"];
}

class BathroomQueue {
  private urgent: Person[] = [];
  private normal: Person[] = [];
  private log: EntryLog[] = [];

  constructor(private agingMs: number) {}

  arrive(p: Omit<Person, "queuedAt">, now = Date.now()): void {
    const person: Person = { ...p, queuedAt: now };

    // Regla: KID o MEDICAL entran como URGENT automáticamente
    if (person.reason === "KID" || person.reason === "MEDICAL") {
      person.priority = "URGENT";
    }

    (person.priority === "URGENT" ? this.urgent : this.normal).push(person);
  }

  // Atiende si existe un cubículo libre en 'now'. Si ambos ocupados, retorna null.
  serveNext(stalls: Stall[], now = Date.now()): EntryLog | null {
    this.applyAging(now);

    const free = stalls
      .filter(s => s.busyUntil <= now)
      .sort((a, b) => a.busyUntil - b.busyUntil)[0];

    if (!free) return null;

    const next = this.urgent.shift() ?? this.normal.shift() ?? null;
    if (!next) return null;

    free.busyUntil = now + next.minutes * 60_000;

    const entry: EntryLog = {
      personId: next.id,
      name: next.name,
      stallId: free.id,
      enteredAt: now,
      priority: next.priority,
      reason: next.reason,
    };

    this.log.push(entry);
    return entry;
  }

  snapshot() {
    return {
      URGENT: this.urgent.map(p => p.id),
      NORMAL: this.normal.map(p => p.id),
      servedOrder: this.log.map(l => `${l.personId}->${l.stallId}`),
      log: [...this.log],
    };
  }

  private applyAging(now: number): void {
    // NORMAL -> URGENT si espera demasiado
    const keep: Person[] = [];
    for (const p of this.normal) {
      if (now - p.queuedAt >= this.agingMs) {
        p.priority = "URGENT";
        p.queuedAt = now; // reinicia espera al subir
        this.urgent.push(p);
      } else {
        keep.push(p);
      }
    }
    this.normal = keep;
  }
}

const queue = new BathroomQueue(2500); 
const stalls = [
  { id: "S1", busyUntil: 0 },
  { id: "S2", busyUntil: 0 },
] as Stall[];

const t0 = Date.now();

// Llegadas (FIFO real)
queue.arrive({ id: "P1", name: "Luchin",  reason: "NORMAL",  priority: "NORMAL", minutes: 4 }, t0);
queue.arrive({ id: "P2", name: "David", reason: "KID",     priority: "NORMAL", minutes: 2 }, t0 + 200); 
queue.arrive({ id: "P3", name: "Samuel", reason: "NORMAL",  priority: "NORMAL", minutes: 3 }, t0 + 400);
queue.arrive({ id: "P4", name: "Gabriela", reason: "MEDICAL", priority: "NORMAL", minutes: 1 }, t0 + 600); 

console.log("Inicial:", queue.snapshot());

// Entran dos (hay 2 cubículos), urgentes primero, respetando FIFO dentro de urgentes
console.log("Entra:", queue.serveNext(stalls, t0 + 800));
console.log("Entra:", queue.serveNext(stalls, t0 + 900));
console.log("Luego de 2:", queue.snapshot());

// Pasa el tiempo para disparar aging en normales
const tAging = t0 + 4000;

// Intento de entrada en ese instante (solo entra si hay cubículo libre)
console.log("Entra (tras aging):", queue.serveNext(stalls, tAging));
console.log("Final:", queue.snapshot());