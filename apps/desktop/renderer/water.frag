precision highp float;
uniform vec2 size;
uniform vec2 pointer;
uniform float time;
uniform float influence;
uniform vec3 drop;

float bell(float x){return exp(-x*x);}

// A radial slope field viewed from above at a shallow angle. Perturb the
// wavefronts before reflecting the light so the bands break up into arcs.
vec2 wave(vec2 p,float t){
    float r=length(p);
    vec2 dir=p/(r+0.001);
    float a=sin(5.5*p.x+3.3*p.y+0.24*t);
    float b=sin(9.4*p.y-2.7*p.x-0.18*t);
    float w=r*(1.0+0.059*a+0.035*b)+0.01*sin(15.0*p.x+0.2*t);
    float phase=43.0*sqrt(w+0.045)-t;
    float slope=sin(phase)+0.38*sin(phase*1.95+0.35*t+1.4*a)+0.16*b;
    return (dir+vec2(b,a)*0.13)*slope*smoothstep(0.0,0.07,r)*exp(-1.85*r);
}

void main(){
    vec2 uv=gl_FragCoord.xy/size;
    uv.y=1.0-uv.y;
    vec2 aspect=vec2(size.x/size.y,1.66);
    vec2 base=vec2(0.802,0.365);
    vec2 q=(uv-base)*aspect;
    q.y-=q.x*0.17;
    vec2 p=(uv-pointer)*aspect;
    float t=time*0.54;
    float rad=length(q);
    vec2 n=wave(q,t)+influence*wave(p*1.55,t*2.7)*0.36;
    vec2 d=(uv-drop.xy)*aspect;
    float front=length(d)-drop.z*0.76;
    n+=d/(length(d)+0.001)*bell(front*7.0)*sin(front*42.0)*max(0.0,1.0-drop.z*0.66)*0.7;
    n+=vec2(sin(uv.y*13.0+uv.x*6.0+t*.36),cos(uv.x*10.0+uv.y*8.0-t*.22))*.06;
    vec3 normal=normalize(vec3(n,1.0));
    vec3 ref=reflect(normalize(vec3(0.11,0.56,-1.0)),normal);
    float mint=bell(rad*3.25)+influence*bell(length(p)*4.0)*.32;
    vec3 tint=mix(vec3(.84,.92,.93),vec3(.48,1.0,.73),min(mint*1.1,1.0));
    float light=0.07*bell((ref.y+0.15)*3.2);
    light+=0.42*bell((ref.x+0.32*ref.y-0.09)*11.0)*bell((ref.y+.135)*2.1);
    light+=0.8*bell((ref.y-0.14)*14.0)*bell((ref.x+.45)*2.3);
    light+=0.32*bell((ref.y-.92)*5.0)*bell(ref.x*1.6);
    light+=0.48*bell((ref.x+0.75)*8.0)*bell((ref.y+.04)*2.3);
    light+=0.28*bell((ref.x-.67)*8.0)*bell((ref.y-.04)*1.6);
    light+=0.18*bell((ref.y+.21)*6.0)*bell((ref.x-.53)*3.2);
    vec3 color=vec3(.034,.058,.061)+vec3(.023,.037,.034)*(.5+.5*ref.y);
    color+=tint*(light+min(mint,1.0)*.11+.025*bell(rad*2.0))*(0.24+.87*bell(rad*1.8)+influence*.17*bell(length(p)*3.));
    gl_FragColor=vec4(color,1.0);
}
