import { Card } from '@/components/ui/card';

export function PlaceholderPage({
  title,
  copy,
}: {
  title: string;
  copy: string;
}) {
  return (
    <div className="page-grid">
      <Card>
        <div className="card-header">
          <div>
            <h1 className="section-title">{title}</h1>
            <p className="section-copy">{copy}</p>
          </div>
        </div>

        <div className="empty-state">
          Bu modülün sayfa iskeleti hazır. Sonraki adımda gerçek query/mutation
          ve detay ekranlarını ekleyebiliriz.
        </div>
      </Card>
    </div>
  );
}
