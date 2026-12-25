import { Go, Icon, Row, Section, Sq } from "@/components/id/ui";
import { MENU } from "@/lib/nav";
import { logoutAction } from "@/app/admin/login/actions";

export default function MorePage() {
  return (
    <main className="pad">
      <div className="two">
        {MENU.map((g) => (
          <Section key={g.title} title={g.title}>
            <div className="list">
              {g.items.map((i) => (
                <Row key={i.href} href={i.href} start={<Sq icon={i.icon} />} title={i.label} sub={i.sub} end={<Go />} />
              ))}
            </div>
          </Section>
        ))}
      </div>
      <form action={logoutAction} className="mt-6">
        <button type="submit" className="btn r w">
          <Icon name="خروج" size={20} />
          تسجيل الخروج
        </button>
      </form>
    </main>
  );
}
