import { useEffect } from 'react'
import { Stamp, Eraser } from 'lucide-react'
import { TITLE_FIELDS, TITLE_FIELD_LABEL, isBrandElement } from '@shared/brand'
import { useBoard } from '@renderer/stores/boardStore'
import { Input } from '@renderer/components/ui/input'
import { Button } from '@renderer/components/ui/button'
import { Row, Section } from '@renderer/features/editor/fields'
import { applyBrandToBoard, removeBrandFromBoard, setTitleField, useBrand } from './brandStore'

/** Page properties: title-block fields + apply/remove the office brand kit. */
export function TitleBlockSection(): React.JSX.Element {
  const title = useBoard((s) => s.scene.title)
  const branded = useBoard((s) => s.scene.elements.some(isBrandElement))
  const load = useBrand((s) => s.load)
  useEffect(() => { void load() }, [load])
  return (
    <Section title="Title block & branding">
      {TITLE_FIELDS.map((f) => (
        <Row key={f} label={TITLE_FIELD_LABEL[f]}>
          <Input data-testid={`title-${f}`} className="h-7 text-[12px]" type={f === 'date' ? 'date' : 'text'} value={title[f] ?? ''} onChange={(e) => setTitleField(f, e.target.value)} />
        </Row>
      ))}
      <div className="flex gap-2 pt-1">
        <Button size="sm" data-testid="apply-brand" onClick={() => void applyBrandToBoard()}><Stamp />{branded ? 'Re-apply brand kit' : 'Apply brand kit'}</Button>
        {branded && <Button size="sm" variant="ghost" data-testid="remove-brand" onClick={removeBrandFromBoard}><Eraser />Remove</Button>}
      </div>
    </Section>
  )
}
