import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Pill } from "../../ui/Pill";
import { StopTimeline } from "./StopTimeline";
import { loyaltyLabel, promoLabel, routeHeadline, type Route } from "./model";
import styles from "./routes.module.css";

interface RouteCardProps {
  route: Route;
  pending: boolean;
  disabled: boolean;
  onAccept: (route: Route) => void;
}

export function RouteCard({ route, pending, disabled, onAccept }: RouteCardProps) {
  const headlineId = `route-${route.id}-headline`;
  return (
    <Card className={styles.routeCard}>
      <article aria-labelledby={headlineId} className={styles.routeBody}>
        {route.promo !== null && route.promo > 0 ? (
          <div className={styles.promoRow}>
            <Pill tone="money">{promoLabel(route.promo)}</Pill>
          </div>
        ) : null}
        <h2 id={headlineId} className={styles.headline}>
          {routeHeadline(route)}
        </h2>
        {route.loyaltyAddOn !== null && route.loyaltyAddOn > 0 ? (
          <p className={styles.loyalty}>{loyaltyLabel(route.loyaltyAddOn)}</p>
        ) : null}
        <StopTimeline stops={route.stops} />
        <Button
          variant="outline"
          fullWidth
          onClick={() => onAccept(route)}
          disabled={disabled}
          aria-busy={pending}
          aria-describedby={headlineId}
        >
          {pending ? "Gerando rota…" : "Gerar rota"}
        </Button>
      </article>
    </Card>
  );
}
