import ScrollReveal from "@/components/ScrollReveal";
import dbConnect from "@/lib/dbConnect";
import Room from "@/models/Room";
import Link from "next/link";
import WhyChooseUs from "@/components/WhyChooseUs";
import ReviewCarousel from "@/components/ReviewCarousel";
import Gallery from "@/components/Gallery";
import LocationMap from "@/components/LocationMap";
import StoryHero from "@/components/StoryHero";
import FeaturedRoomsCarousel from "@/components/FeaturedRoomsCarousel";

// ✅ Force dynamic rendering so the page is not statically generated
export const dynamic = "force-dynamic";





type FeaturedRoomRecord = {
  _id: { toString(): string };
  name: string;
  price: number;
  image: string;
  isNewRoom?: boolean;
  isFeatured?: boolean;
  rating?: number;
};

interface RoomData {
  _id: string;
  name: string;
  price: number;
  image: string;
  isNew?: boolean;
  isFeatured?: boolean;
  rating?: number;
}

export default async function HomePage() {
  let rooms: RoomData[] = [];
  try {
    await dbConnect();
    const rawRooms = await Room.find({
      status: "active",
      isFeatured: true,
    })
      .sort({ createdAt: -1 }) // optional, latest first
      .lean<FeaturedRoomRecord[]>();

    rooms = rawRooms.map((room) => ({
      _id: room._id.toString(),
      name: room.name,
      price: room.price,
      image: room.image,
      isNew: room.isNewRoom,
      isFeatured: room.isFeatured,
      rating: room.rating,
    }));
  } catch (error) {
    console.error("Failed to fetch rooms:", error);
  }

  return (
    <div className="bg-[#FAFAFA]">
      <StoryHero />

      <WhyChooseUs />

      <section className="mx-auto max-w-7xl px-4 py-16 sm:py-20">
        <div className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 p-7 text-white shadow-xl sm:flex sm:items-center sm:justify-between sm:gap-8 sm:p-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-teal-300">More places to discover</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">Find your next stay in one place.</h2>
            <p className="mt-3 text-sm leading-6 text-slate-300">Explore published properties, compare rooms and book directly with your chosen host.</p>
          </div>
          <Link href="/properties" className="mt-6 inline-flex shrink-0 items-center justify-center rounded-xl bg-teal-400 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-teal-300 sm:mt-0">Explore properties</Link>
        </div>
      </section>

      {/* Featured Rooms Section */}
      <section className="py-16 max-w-7xl mx-auto px-4">
        <ScrollReveal>
          {rooms.length > 0 ? (
            <FeaturedRoomsCarousel rooms={rooms} />
          ) : (
            <p className="text-center text-gray-500">
              No featured rooms available right now.
            </p>
          )}
        </ScrollReveal>
      </section>

      <Gallery />

      <section className="py-16 bg-white/30 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4">
          <ScrollReveal>
            <ReviewCarousel />
          </ScrollReveal>
        </div>
      </section>

      <LocationMap />
    </div>
  );
}