(() => {
  'use strict';
  // K and root are set once per page in histogram.js before any neighbor request.
  const N=120715, blockSize=1024;
  const widths=[30,236,1887,15090];
  const blocks=new Map();
  const popcount=new Uint8Array(256);
  for(let b=1;b<256;b++)popcount[b]=popcount[b>>1]+(b&1);
  let permutation;

  async function load(path){
    const response=await fetch(root+path);
    if(!response.ok)throw Error('Neighbor download failed ('+response.status+').');
    return pako.ungzip(new Uint8Array(await response.arrayBuffer()));
  }

  async function loadPermutation(){
    const raw=await load('perm.bin');
    if(raw.byteLength!==N*4)throw Error('Incomplete neighbor index.');
    const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
    const perm=new Int32Array(N), inverse=new Int32Array(N).fill(-1);
    for(let j=0;j<N;j++){
      const i=view.getInt32(4*j,true);
      if(i<0||i>=N||inverse[i]!==-1)throw Error('Invalid neighbor index.');
      perm[j]=i;inverse[i]=j;
    }
    return {perm,inverse};
  }

  async function loadBlock(path,rows){
    const raw=await load(path);
    if(raw.length<rows*widths[0])throw Error('Truncated neighbor block.');
    // A set bit stores one byte in the next layer. Omitted zeros add no set
    // bits, so we can locate every row without expanding the entire block.
    const starts=[Uint32Array.from({length:rows+1},(_,i)=>i*widths[0])];
    for(let layer=1;layer<widths.length;layer++){
      const previous=starts[layer-1], next=new Uint32Array(rows+1);
      next[0]=previous[rows];
      for(let r=0;r<rows;r++){
        let n=0;
        for(let j=previous[r];j<previous[r+1];j++)n+=popcount[raw[j]];
        if(n>widths[layer]||next[r]+n>raw.length)throw Error('Invalid neighbor block.');
        next[r+1]=next[r]+n;
      }
      starts.push(next);
    }
    if(starts[widths.length-1][rows]!==raw.length)throw Error('Neighbor block length mismatch.');
    return {raw,starts};
  }

  async function getNeighbors(model,index){
    if(!/^[a-zA-Z0-9_-]+$/.test(model)||!Number.isInteger(index)||index<0||index>=N)throw Error('Invalid neighbor query.');
    if(!permutation)permutation=loadPermutation().catch(e=>{permutation=null;throw e});
    const {perm,inverse}=await permutation;
    const j=inverse[index], block=Math.floor(j/blockSize), row=j%blockSize;
    const path='graphs/'+model+'/'+block+'.bin';
    let entry=blocks.get(path);
    if(entry)blocks.delete(path);
    else{
      entry=loadBlock(path,Math.min(blockSize,N-block*blockSize)).catch(e=>{
        if(blocks.get(path)===entry)blocks.delete(path);
        throw e;
      });
    }
    blocks.set(path,entry);
    if(blocks.size>4)blocks.delete(blocks.keys().next().value);
    const {raw,starts}=await entry;
    let mask=raw.subarray(starts[0][row],starts[0][row+1]);
    for(let layer=1;layer<widths.length;layer++){
      const next=new Uint8Array(widths[layer]);
      let cursor=starts[layer][row];
      for(let k=0;k<next.length;k++){
        if(mask[k>>3]&(1<<(k&7))){
          const byte=raw[cursor++];
          if(!byte)throw Error('Invalid neighbor mask.');
          next[k]=byte;
        }
      }
      if(cursor!==starts[layer][row+1])throw Error('Invalid neighbor mask length.');
      mask=next;
    }
    const members=[];
    for(let b=0;b<mask.length;b++){
      if(!mask[b])continue;
      for(let bit=0;bit<8;bit++){
        if(!(mask[b]&(1<<bit)))continue;
        const col=b*8+bit;
        if(col>=N||col===j)throw Error('Invalid neighbor ID.');
        members.push(perm[col]);
      }
    }
    if(members.length!==K)throw Error('Incomplete neighbor set.');
    return members;
  }
  window.getNeighbors=getNeighbors;
})();
