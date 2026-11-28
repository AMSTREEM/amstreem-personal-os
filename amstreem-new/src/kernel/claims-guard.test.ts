import {describe,expect,it} from 'vitest';
import {assertAiClaimState} from './claims-guard';
describe('AI claim-state guard',()=>{
 it('rejects confirmed claims',()=>{expect(()=>assertAiClaimState('confirmed')).toThrow(/cannot create confirmed/);});
 it('allows non-confirmed epistemic states',()=>{for(const state of ['known','observed','suspected','recommended'])expect(()=>assertAiClaimState(state)).not.toThrow();});
 it('rejects unknown states',()=>{expect(()=>assertAiClaimState('invented')).toThrow(/Unsupported/);});
});
